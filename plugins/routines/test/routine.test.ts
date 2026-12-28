// Routines run by the plugin's own clock: what starts them, as whom, within which limits, and what stops them.
import assert from "node:assert/strict";
import { once } from "node:events";
import { existsSync } from "node:fs";
import { createServer, type Server, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { join } from "node:path";
import { afterEach, beforeEach, it } from "node:test";
import { setTimeout } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import {
	BACKGROUND_CONTEXT as context,
	editor,
	participant,
	Workspace,
	type WorkspaceId,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import { makeThing, makeWorkspace, Things } from "@earendil-works/pi-roam/v1/server";
import { callAnswer, person } from "@earendil-works/pi-roam/v1/testing";
import { Endless, PaperAdded, Reindex } from "../../../testing/routine-parts/contract.ts";
import { Agent, LEAST, Routine, Schedule, type Setup, type When } from "../contract.ts";
import {
	answer,
	as,
	asked,
	draftIn,
	dropFrom,
	endWorld,
	held,
	must,
	newWorld,
	runEnds,
	runNow,
	runsWhen,
	save,
	statusWhen,
	talkWith,
	type World,
	withRules,
} from "./world.ts";

const GUARD = fileURLToPath(new URL("../../guard/", import.meta.url));
const realNow = Date.now;
let w: World | undefined;
let http: Server | undefined;

const started = async (script?: readonly string[]): Promise<World> => {
	w = await newWorld(script);

	return w;
};

/** Moves the machine's clock, as after `ms` of sleep. */
const sleepFor = (ms: number): void => {
	const from = Date.now;
	Date.now = () => from() + ms;
};

beforeEach(() => {
	Date.now = realNow;
});

afterEach(async () => {
	Date.now = realNow;
	http?.close();
	http = undefined;

	if (w !== undefined) {
		await endWorld(w);
		w = undefined;
	}
});

/** A routine of another plugin's parts, turned on. */
const withParts = async (
	world: World,
	kinds: readonly { readonly name: string }[],
	limits: Partial<Setup> = {},
): Promise<WorkspaceId> =>
	world.server.host.root(async (ctx) => {
		const things = await ctx.get(Things, {});
		const by = { kind: "person", person: world.owner.person } as const;
		const setup: Setup = { ...LEAST, ...limits };
		const at = { workspace: world.place, name: "Papers", input: { setup, on: true }, by };
		const { workspace } = await makeWorkspace(things, Routine, at, ctx);

		for (const kind of kinds) {
			await makeThing(things, kind as typeof Reindex, { workspace, name: "Part", input: {}, by }, ctx);
		}

		return workspace;
	}, context);

const finish = (result: string, note: string): string =>
	callAnswer("codemode", {
		code: `await tools.pedroklein__routines__rules__finish(${JSON.stringify({ result, note })}); return "ok";`,
	});

it("runs once for a person and stays off", async () => {
	const world = await started(["Version 2 is out.\nMore about it."]);
	const routine = await save(world, "once", draftIn(world));
	const run = await runEnds(world, routine);

	assert.equal(run.state, "done");
	assert.equal(run.note, "Version 2 is out.");
	assert.match(run.why, /tried it once/);
	const { on, next, does, starts } = await statusWhen(world, routine, () => true);
	assert.deepEqual({ on, next, starts }, { on: false, next: 0, starts: [] });
	assert.equal(does[0]?.label, "Check for a new release.");
	assert.match(await talkWith(world, must(run.session), "Version 2"), /Check for a new release\./);
	assert.deepEqual(world.server.errors, []);
});

it("starts when its time has come, once for all the times it slept through", async () => {
	const world = await started();
	const routine = await save(world, "on", draftIn(world, { starts: [{ kind: "every", minutes: 30 }] }));
	const { next } = await statusWhen(world, routine, (status) => status.next > 0);
	assert.ok(next > Date.now() && next <= Date.now() + 30 * 60_000);

	sleepFor(5 * 60 * 60_000);
	const run = await runEnds(world, routine);
	assert.equal(run.why, "Every 30 minutes");
	assert.equal((await runsWhen(world, routine, () => true)).length, 1);
	await statusWhen(world, routine, (status) => status.next > Date.now());
});

it("goes on with the same run after a restart", async () => {
	const world = await started([callAnswer("bash", { command: "touch begun; sleep 6" }), "Woke up."]);
	const routine = await save(world, "once", draftIn(world, { level: "commands" }));
	const [before] = await runsWhen(world, routine, ([run]) => run?.state === "running");

	while (!existsSync(join(world.folder, "begun"))) {
		await setTimeout(100);
	}

	world.server = await world.server.restart(context);
	const run = await runEnds(world, routine);
	assert.equal(run.session, before?.session);
	assert.deepEqual({ state: run.state, note: run.note }, { state: "done", note: "Woke up." });
	assert.equal((await runsWhen(world, routine, () => true)).length, 1);
});

it("ends a run as it says itself", async () => {
	const world = await started([finish("nothing", "No new release"), "Bye."]);
	const run = await runEnds(world, await save(world, "once", draftIn(world)));
	assert.deepEqual({ state: run.state, note: run.note }, { state: "nothing", note: "No new release" });
});

it("tells a run that stops early to go on, until it says it is done", async () => {
	const world = await started(["Half of it.", "Nearly.", finish("done", "All three moved"), "Bye."]);
	const run = await runEnds(world, await save(world, "once", draftIn(world, { rounds: 5 })));
	assert.deepEqual({ state: run.state, note: run.note }, { state: "done", note: "All three moved" });
	const talk = await talkWith(world, must(run.session), "Bye.");
	assert.match(talk, /round 2 of 5/);
	assert.match(talk, /round 3 of 5/);
});

it("fails a run that isn't done after its rounds", async () => {
	const world = await started(["Still not."]);
	const run = await runEnds(world, await save(world, "once", draftIn(world, { rounds: 2 })));
	assert.deepEqual({ state: run.state, note: run.note }, { state: "failed", note: "Not done after 2 rounds" });
});

/** How often the model of `refusing` was asked. */
let requests = 0;

/** A model that refuses its first `refusals` requests with `message`, then answers. `first` is what it says before all that. */
async function refusing(refusals: number, message = "The reply was malformed", first?: object): Promise<string> {
	requests = 0;

	const says = (response: ServerResponse, delta: object, reason: string): void => {
		const choice = { index: 0, delta: { role: "assistant", ...delta }, finish_reason: reason };
		response.writeHead(200, { "content-type": "text/event-stream" });
		response.write(`data: ${JSON.stringify({ id: "1", object: "chat.completion.chunk", choices: [choice] })}\n\n`);
		response.end("data: [DONE]\n\n");
	};

	http = createServer((request, response) => {
		request.resume();
		requests += 1;

		if (requests === 1 && first !== undefined) {
			says(response, first, "tool_calls");

			return;
		}

		if (requests <= refusals) {
			response.writeHead(400, { "content-type": "application/json" });
			response.end(JSON.stringify({ error: { message } }));

			return;
		}

		says(response, { content: "Here now." }, "stop");
	});

	http.listen(0, "127.0.0.1");
	await once(http, "listening");

	return `http://127.0.0.1:${String((http.address() as AddressInfo).port)}`;
}

it("goes on once when its model fails, a minute later", async () => {
	w = await newWorld([], await refusing(1));
	const routine = await save(w, "once", draftIn(w));

	while (requests === 0) {
		await setTimeout(100);
	}

	await setTimeout(6000);
	assert.equal(requests, 1);
	sleepFor(60_000);
	const run = await runEnds(w, routine);
	assert.deepEqual({ state: run.state, note: run.note }, { state: "done", note: "Here now." });
});

it("ends at once when its model fails after it said how it went", async () => {
	const code = 'await tools.pedroklein__routines__rules__finish({ result: "done", note: "Wrote it." })';
	const ending = { name: "codemode", arguments: JSON.stringify({ code }) };
	const first = { tool_calls: [{ index: 0, id: "one", type: "function", function: ending }] };
	w = await newWorld([], await refusing(100, undefined, first));
	const run = await runEnds(w, await save(w, "once", draftIn(w)));
	assert.deepEqual({ state: run.state, note: run.note }, { state: "done", note: "Wrote it." });
	assert.equal(requests, 2);
});

it("fails when its model fails again, and says why", async () => {
	const inner = { error: { code: 429, message: "You exceeded your quota.\nTry again in 37 s." } };
	w = await newWorld([], await refusing(100, JSON.stringify(inner, null, 2)));
	const routine = await save(w, "once", draftIn(w));
	sleepFor(60_000);
	const run = await runEnds(w, routine);
	assert.deepEqual({ state: run.state, note: run.note }, { state: "failed", note: "You exceeded your quota." });
	assert.match(run.why, /tried it once/);
});

it("stops a run that costs more than it may", async () => {
	const world = await started();
	const run = await runEnds(world, await withParts(world, [Endless, PaperAdded]));
	assert.deepEqual({ state: run.state, note: run.note }, { state: "failed", note: "Stopped at its limit of $1" });
});

it("stops a run that works longer than it may", async () => {
	const world = await started();
	const routine = await withParts(world, [Endless, PaperAdded], { dollars: 5, minutes: 2 });
	await runsWhen(world, routine, ([run]) => run?.state === "running");
	const from = realNow();
	Date.now = () => from + (realNow() - from) * 10;
	const run = await runEnds(world, routine);

	assert.deepEqual(
		{ state: run.state, note: run.note },
		{ state: "failed", note: "Stopped at its limit of 2 minutes" },
	);
});

it("waits for an answer without counting it as work, then goes on", async () => {
	const world = await started([
		callAnswer("codemode", {
			code: 'await tools.pi__things__workspace__ask({ question: "Which branch?", why: "To go on" }); return "asked";',
		}),
		"I asked.",
		"On main, then.",
	]);

	const routine = await save(world, "once", draftIn(world, { minutes: 5 }));
	await runsWhen(world, routine, ([run]) => run?.state === "asks");
	sleepFor(50_000);
	await runsWhen(world, routine, ([run]) => (run?.askedMs ?? 0) >= 50_000);
	const { request } = await asked(world);
	await answer(world, request, { text: "main" });
	const run = await runEnds(world, routine);
	assert.deepEqual({ state: run.state, note: run.note }, { state: "done", note: "On main, then." });
	assert.ok(run.workedMs < 50_000);
});

it("waits for Guard without counting it as work", async () => {
	w = await newWorld([callAnswer("bash", { command: "git push --force" }), "It said no."], undefined, [GUARD]);
	const world = w;
	const routine = await save(world, "once", draftIn(world, { level: "commands" }));
	await runsWhen(world, routine, ([run]) => run?.state === "asks");
	await answer(world, (await asked(world)).request, null);
	assert.equal((await runEnds(world, routine)).note, "It said no.");
});

it("stops a run when a person says so", async () => {
	const world = await started([callAnswer("bash", { command: "sleep 60" }), "Late."]);
	const routine = await save(world, "once", draftIn(world, { level: "commands" }));
	const [run] = await runsWhen(world, routine, ([first]) => first?.state === "running");
	await withRules(world, routine, async (rules, ctx) => rules.halt({ run: run?.run ?? "" }, ctx));
	const ended = await runEnds(world, routine);
	assert.equal(ended.state, "stopped");
	assert.match(ended.note, /^Stopped by /);
});

it("pauses itself after failures in a row, asks once in the Inbox, and tries again when told", async () => {
	const world = await started([finish("failed", "The registry is down"), "Bye."]);
	const draft = draftIn(world, { starts: [{ kind: "every", minutes: 60 }], failures: 2 });
	const routine = await save(world, "on", draft);

	for (const count of [1, 2]) {
		await runNow(world, routine);
		await runEnds(world, routine, count);
	}

	const paused = await statusWhen(world, routine, (status) => (status.paused?.request ?? null) !== null);
	assert.equal(paused.on, false);
	const { request, input } = await asked(world);
	assert.equal(request, paused.paused?.request);

	assert.deepEqual(input, {
		routine,
		name: "Release check",
		why: "failures",
		as: paused.as.name,
		notes: ["The registry is down", "The registry is down"],
	});

	await assert.rejects(runNow(world, routine), /paused itself/);
	await answer(world, request, "again");
	await statusWhen(world, routine, (status) => status.on && status.paused === null);
	const runs = await runsWhen(world, routine, (all) => all.length === 3);
	assert.match(runs[0]?.why ?? "", /said to try again/);
});

it("stays off when the question about its pause is answered so, or turned off on its page", async () => {
	const world = await started([finish("failed", "No"), "Bye."]);
	const routine = await save(world, "on", draftIn(world, { starts: [{ kind: "every", minutes: 60 }], failures: 1 }));
	await runNow(world, routine);
	await answer(world, (await asked(world)).request, "off");
	const status = await statusWhen(world, routine, ({ paused }) => paused === null);
	assert.equal(status.on, false);
});

it("pauses when the person it runs as may no longer, and an Editor takes over", async () => {
	const world = await started();
	const bruno = await person(world.server, { name: "Bruno", in: [world.place], role: "editor" }, context);
	const routine = await save(world, "on", draftIn(world, { starts: [{ kind: "every", minutes: 60 }] }), bruno);
	assert.equal((await statusWhen(world, routine, () => true)).as.name, "Bruno");
	await dropFrom(world, world.place, bruno);

	await runNow(world, routine);
	const paused = await statusWhen(world, routine, (status) => (status.paused?.request ?? null) !== null);
	assert.equal(paused.paused?.why, "person");
	await withRules(world, routine, async (rules, ctx) => rules.takeOver({}, ctx));
	const status = await statusWhen(world, routine, ({ on }) => on);
	assert.equal(status.as.person, world.owner.person);
	const run = await runEnds(world, routine);
	assert.equal(run.state, "done");
});

it("runs another plugin's parts, and starts nothing twice for one thing that happened", async () => {
	const world = await started();

	const routine = await withParts(world, [Reindex, PaperAdded]);
	const run = await runEnds(world, routine);
	assert.deepEqual({ why: run.why, note: run.note }, { why: "Paper 7 was added", note: "Indexed papers/7.pdf" });
	const looked = Date.now() + 4000;
	await statusWhen(world, routine, ({ next }) => next > looked);
	assert.equal((await runsWhen(world, routine, () => true)).length, 1);
});

it("lets nobody start its agent past its rules, as somebody else", async () => {
	const world = await started();
	const routine = await save(world, "once", draftIn(world));
	await runEnds(world, routine);
	const ana = await person(world.server, { name: "Ana", in: [world.place], role: "editor" }, context);

	await assert.rejects(
		as(world, ana, async (ctx) => {
			const work = withTicks(await held(Agent, routine, ctx), "work");

			return work?.begin(
				{ run: "mine", title: "", text: "", person: world.owner.person, values: [], at: null },
				ctx,
			);
		}),
		/Only the routine's own clock/,
	);
});

it("lets nobody without the place make one, or change another's place", async () => {
	const world = await started();
	const vera = await person(world.server, { name: "Vera", in: [world.place], role: "participant" }, context);
	await assert.rejects(save(world, "on", draftIn(world), vera), /may not make a routine there/);
	const routine = await save(world, "once", draftIn(world));
	await assert.rejects(save(world, "on", draftIn(world, { routine }), vera), /Only an Editor/);
});

it("changes what a routine is from a new draft", async () => {
	const world = await started();
	const routine = await save(world, "once", draftIn(world, { starts: [{ kind: "every", minutes: 60 }] }));
	await runEnds(world, routine);
	const when: When = { kind: "weekly", days: ["mon", "tue", "wed", "thu", "fri"], at: "08:00" };

	const change = {
		routine,
		name: "Release watch",
		starts: [when],
		prompt: "Look for releases.",
		level: "edit",
		memory: true,
	};

	assert.equal(await save(world, "on", draftIn(world, change as Parameters<typeof draftIn>[1])), routine);

	const status = await statusWhen(world, routine, ({ on, starts }) => on && starts[0]?.label === "Weekdays at 08:00");
	assert.equal(status.does[0]?.label, "Look for releases.");

	await withRules(world, routine, async (rules, ctx) => {
		assert.equal(rules.setup.value.level, "edit");
		assert.equal((await ctx.get(Workspace, { workspace: routine })).info.value.name, "Release watch");
	});

	await save(world, "on", draftIn(world, { routine }));
	const bare = await statusWhen(world, routine, ({ starts }) => starts.length === 0);
	assert.equal(bare.next, 0);
});

for (const { name, when, zone, since, starts } of [
	{
		name: "weekdays keep their hour over the change of the clocks",
		when: { kind: "weekly", days: ["mon", "fri"], at: "08:00" },
		zone: "Europe/Berlin",
		since: "2027-03-26T12:00:00Z",
		starts: "2027-03-29T06:00:00Z",
	},
	{
		name: "the 31st is the last day of a shorter month",
		when: { kind: "monthly", day: 31, at: "09:30" },
		zone: "America/Sao_Paulo",
		since: "2027-02-01T00:00:00Z",
		starts: "2027-02-28T12:30:00Z",
	},
	{
		name: "once",
		when: { kind: "once", date: "2027-01-05", at: "18:00" },
		zone: "UTC",
		since: "2027-01-01T00:00:00Z",
		starts: "2027-01-05T18:00:00Z",
	},
] as { name: string; when: When; zone: string; since: string; starts: string }[]) {
	it(`schedule: ${name}`, async () => {
		const world = await started();
		const routine = await save(world, "once", draftIn(world, { starts: [{ kind: "every", minutes: 60 }], zone }));
		const at = Date.parse(starts);

		await as(world, world.owner, async (ctx) => {
			const schedule = await held(Schedule, routine, ctx);
			await schedule.setTimes?.({ when, zone }, ctx);
			const look = async (now: number) => schedule.look?.({ since: Date.parse(since), now }, ctx);
			assert.deepEqual((await look(at - 1))?.starts, []);
			assert.equal((await look(at - 1))?.again, at);
			assert.equal((await look(at))?.starts.length, 1);
		});
	});
}

it("lets an Editor of the place make a routine, and no Participant", async () => {
	const world = await started();
	const ana = await person(world.server, { name: "Ana", in: [world.place], role: editor }, context);
	const ben = await person(world.server, { name: "Ben", in: [world.place], role: participant }, context);

	await save(world, "on", draftIn(world), ana);
	await assert.rejects(save(world, "on", draftIn(world), ben), /may not make a routine/);
});
