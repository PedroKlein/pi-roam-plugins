// A run that does several things one after the other: what each step is told and may do, sending back, and approval.
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { afterEach, it } from "node:test";
import { BACKGROUND_CONTEXT as context, type RequestId, until, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import { callAnswer } from "@earendil-works/pi-roam/v1/testing";
import { type Approving, type Draft, type Step, Steps, type Walk } from "../contract.ts";
import {
	answer,
	as,
	asked,
	draftIn,
	endWorld,
	held,
	must,
	newWorld,
	runEnds,
	runsWhen,
	save,
	soon,
	talkWith,
	type World,
	withRules,
} from "./world.ts";

let w: World | undefined;

afterEach(async () => {
	if (w !== undefined) {
		await endWorld(w);
		w = undefined;
	}
});

const agent = (name: string, prompt: string, change: object = {}): Step => ({ kind: "agent", name, prompt, ...change });

const command = (name: string, line: string, change: object = {}): Step => ({
	kind: "command",
	name,
	command: line,
	...change,
});

const ofSteps = (world: World, steps: readonly Step[], change: Partial<Draft> = {}): Draft =>
	draftIn(world, { prompt: "", steps: [...steps], ...change });

/** The steps of the newest run, once they are as `test` says. */
const walked = async (world: World, routine: WorkspaceId, test: (walk: Walk) => boolean = () => true): Promise<Walk> =>
	as(world, world.owner, async (ctx) => {
		const { walks } = (await held(Steps, routine, ctx)) as unknown as { walks: Parameters<typeof until<Walk[]>>[0] };
		const fits = ([walk]: readonly Walk[]): boolean => walk !== undefined && test(walk);

		return must(structuredClone(await soon(until(walks, fits, ctx), () => JSON.stringify(walks.value)))[0]);
	});

const states = ({ marks }: Walk): string[] => marks.map(({ name, state }) => `${name} ${state}`);

const BUILD = command("Build", 'echo "$step_text" >> told; echo x >> built; echo "Built $(wc -l < built | tr -d " ")"');
const TESTS = command("Tests", '[ "$(wc -l < built)" -ge 2 ] || { echo "One is too few"; exit 1; }', { back: "Build" });

it("goes back to an earlier step with what was wrong, and on once it is good", async () => {
	w = await newWorld();
	const last = command("Say", 'echo "After: $step_text"');
	const routine = await save(w, "once", ofSteps(w, [BUILD, TESTS, last]));
	const run = await runEnds(w, routine);
	assert.deepEqual([run.state, run.step], ["done", undefined]);

	assert.deepEqual(states(await walked(w, routine)), [
		"Build done",
		"Tests back",
		"Build done",
		"Tests done",
		"Say done",
	]);

	assert.equal(await readFile(join(w.folder, "told"), "utf8"), "\nOne is too few\n");
	assert.deepEqual(w.server.errors, []);
});

it("fails once a step sent back too often", async () => {
	w = await newWorld();
	const never = command("Tests", "echo Still red; exit 1", { back: "Build", times: 1 });
	const routine = await save(w, "once", ofSteps(w, [BUILD, never]));
	const run = await runEnds(w, routine);
	assert.equal(run.state, "failed");
	assert.match(run.note, /^Tests: sent back 1 times, and still: /);
	assert.deepEqual(states(await walked(w, routine)), ["Build done", "Tests back", "Build done", "Tests back"]);
});

it("gives each agent a session of its own, with what it may do and what the ones before it said", async () => {
	w = await newWorld([callAnswer("bash", { command: "touch made" }), "Said by an agent."]);

	const routine = await save(
		w,
		"once",
		ofSteps(w, [agent("Plan", "Make a plan."), agent("Build", "Do the plan.", { level: "commands" })]),
	);

	const { marks } = await walked(w, routine, (walk) => walk.marks.length === 2);
	const plan = await talkWith(w, must(must(marks[0]).session), "Said by an agent.");
	assert.match(plan, /Make a plan\./);
	assert.match(plan, /may not use bash/);
	assert.equal(existsSync(join(w.folder, "made")), false);
	const run = await runEnds(w, routine);
	assert.deepEqual([run.state, run.note], ["done", "Said by an agent."]);
	const [, second] = (await walked(w, routine)).marks;
	const build = await talkWith(w, must(must(second).session), "Said by an agent.");
	assert.match(build, /<step name="Plan">\nSaid by an agent\.\n<\/step>/);
	assert.doesNotMatch(build, /may not use bash/);
	assert.equal(existsSync(join(w.folder, "made")), true);
	assert.deepEqual(w.server.errors, []);
});

it("hands on the last answer of an agent that finished with only a line", async () => {
	const plan = "Collapse the spaces.\n\n1. Change slug.js.\n2. Add a test.";
	const code = `await tools.pedroklein__routines__rules__finish({ result: "done", note: "Planned it" }); return "ok";`;
	w = await newWorld([callAnswer("codemode", { code }), plan]);
	const go: Step = { kind: "approval", name: "Go on?", back: "Plan" };
	await save(w, "once", ofSteps(w, [agent("Plan", "Make a plan."), go, command("End", "echo Done")]));
	const { input } = await waiting(w);
	assert.equal(input.said, plan);
});

it("shows a person every line that a command printed, and hands them on as they are", async () => {
	w = await newWorld();
	const lines = command("Tests", "echo '> one'; echo two");
	const go: Step = { kind: "approval", name: "Go on?", back: "Tests" };
	const routine = await save(w, "once", ofSteps(w, [lines, go, command("End", 'echo "$step_text" > told')]));
	const { request, input } = await waiting(w);
	assert.equal(input.said, "```\n> one\ntwo\n```");
	await answer(w, request, { how: "on", comment: "" });
	await runEnds(w, routine);
	assert.equal(await readFile(join(w.folder, "told"), "utf8"), "> one\ntwo\n");
});

const APPROVED: readonly Step[] = [
	BUILD,
	{ kind: "approval", name: "Is it right?", back: "Build" },
	command("End", 'echo "Out: $step_text"'),
];

const waiting = async (world: World): Promise<{ request: RequestId; input: Approving }> =>
	(await asked(world)) as { request: RequestId; input: Approving };

it("waits for a person, who sends it back with a comment and then says to go on", async () => {
	w = await newWorld();
	const routine = await save(w, "once", ofSteps(w, APPROVED));
	const first = await waiting(w);
	assert.deepEqual([first.input.step, first.input.from, first.input.said], ["Is it right?", "Build", "Built 1"]);
	const [run] = await runsWhen(w, routine, ([one]) => one?.state === "asks");
	assert.equal(run?.step, "Is it right?");
	// A run keeps the steps it started with.
	await save(w, "keep", ofSteps(w, [command("Other", "echo Other")], { routine }));
	w.server = await w.server.restart(context);
	await answer(w, first.request, { how: "back", comment: "Twice, please" });
	const second = await waiting(w);
	assert.notEqual(second.request, first.request);
	assert.equal(second.input.said, "Built 2");
	assert.match(await readFile(join(w.folder, "told"), "utf8"), /sent it back: Twice, please/);
	await answer(w, second.request, { how: "on", comment: "" });
	const ended = await runEnds(w, routine);
	assert.deepEqual([ended.state, ended.note], ["done", "Out: Built 2"]);

	assert.deepEqual(states(await walked(w, routine)), [
		"Build done",
		"Is it right? back",
		"Build done",
		"Is it right? done",
		"End done",
	]);
});

it("takes its question back when the run is stopped", async () => {
	w = await newWorld();
	const routine = await save(w, "once", ofSteps(w, APPROVED));
	await waiting(w);
	const [run] = await runsWhen(w, routine, ([one]) => one?.state === "asks");
	await withRules(w, routine, async (rules, ctx) => rules.halt({ run: must(run).run }, ctx));
	assert.equal((await runEnds(w, routine)).state, "stopped");

	assert.deepEqual(states(await walked(w, routine, ({ marks }) => marks.at(-1)?.state === "stopped")), [
		"Build done",
		"Is it right? stopped",
	]);
});

it("refuses steps that couldn't work", async () => {
	w = await newWorld();
	const world = w;

	for (const [steps, why] of [
		[[], /Give it a step/],
		[[BUILD, BUILD], /Two steps are called "Build"/],
		[[TESTS, BUILD], /only send back to an earlier step/],
		[[agent("Plan", " ")], /"Plan" has nothing to do yet/],
	] as const) {
		await assert.rejects(save(world, "keep", ofSteps(world, steps)), why);
	}
});
