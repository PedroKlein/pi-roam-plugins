// How a routine is used: with blanks filled in, from several starts, as a command without a model, by an agent as a
// tool, and who hears what came out.
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { afterEach, beforeEach, it } from "node:test";
import { BACKGROUND_CONTEXT as context, until, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import { callAnswer, person } from "@earendil-works/pi-roam/v1/testing";
import { type Blank, type Draft, Making, type Template, type Values } from "../contract.ts";
import {
	answer,
	as,
	asked,
	chat,
	draftIn,
	endWorld,
	must,
	newWorld,
	runEnds,
	runsWhen,
	save,
	statusWhen,
	talkWith,
	type World,
	withRules,
} from "./world.ts";

const realNow = Date.now;
let w: World | undefined;

beforeEach(() => {
	Date.now = realNow;
});

afterEach(async () => {
	Date.now = realNow;

	if (w !== undefined) {
		await endWorld(w);
		w = undefined;
	}
});

const started = async (script: readonly string[] = ["All good."]): Promise<World> => {
	w = await newWorld(script);

	return w;
};

const REPO: Blank = { key: "repo", label: "Repository", value: "", choices: [], ask: true };
const STRICT: Blank = { key: "strict", label: "How strict", value: "low", choices: ["low", "high"], ask: false };
const HOURLY = { kind: "every", minutes: 60 } as const;
const INBOX = { to: { kind: "inbox" }, when: "news" } as const;

const runWith = async (world: World, routine: WorkspaceId, values: Values): Promise<unknown> =>
	withRules(world, routine, async (rules, ctx) => rules.runNow({ values }, ctx));

it("fills a run's blanks in, and asks only for the ones that change", async () => {
	const world = await started();
	const prompt = "Review {{repo}}, {{ strict }}ly. Keep {{this}}.";
	const routine = await save(world, "keep", draftIn(world, { prompt, blanks: [REPO, STRICT] }));

	await assert.rejects(runWith(world, routine, []), /Fill in Repository first/);
	await assert.rejects(runWith(world, routine, [{ key: "strict", value: "high" }]), /doesn't ask for "strict"/);

	await runWith(world, routine, [{ key: "repo", value: "acme/shop" }]);
	const run = await runEnds(world, routine);
	assert.deepEqual(run.values, [{ key: "repo", value: "acme/shop" }]);

	assert.match(
		await talkWith(world, must(run.session), "All good."),
		/Review acme\/shop, lowly\. Keep \{\{this\}\}\./,
	);
});

it("never starts by itself with an empty blank or a choice that is none", async () => {
	const world = await started();
	const draft = draftIn(world, { starts: [HOURLY], blanks: [REPO] });
	await assert.rejects(save(world, "on", draft), /Fill in Repository first/);
	const wrong = { ...STRICT, value: "lots" };
	await assert.rejects(save(world, "once", { ...draft, blanks: [wrong] }), /How strict is one of: low, high/);
	await assert.rejects(save(world, "keep", { ...draft, blanks: [REPO, REPO] }), /Two blanks are called "repo"/);
});

it("runs a command without a model, with its blanks as variables and never as code", async () => {
	const world = await started();
	const command = 'printf "for %s\\nlooked at %s" "$ROUTINE_TEXT" "$repo"';
	const check = { command: 'echo "check $repo"', changed: false };
	const routine = await save(world, "keep", draftIn(world, { prompt: "", command, check, blanks: [REPO] }));
	await runWith(world, routine, [{ key: "repo", value: '$(touch leak)"; touch leak' }]);
	const run = await runEnds(world, routine);

	assert.deepEqual(
		{ state: run.state, note: run.note, session: run.session, cost: run.cost },
		{ state: "done", note: 'looked at $(touch leak)"; touch leak', session: null, cost: 0 },
	);

	assert.equal(existsSync(join(world.folder, "leak")), false);
	assert.deepEqual(world.server.errors, []);
});

for (const [name, command, state, note] of [
	["prints nothing", "true", "done", ""],
	["ends with an error", "echo half; echo no space left >&2; exit 3", "failed", "no space left"],
	["ends with a code alone", "exit 1", "failed", "It ended with code 1"],
] as const) {
	it(`tells how a command that ${name} went`, async () => {
		const world = await started();
		const run = await runEnds(world, await save(world, "once", draftIn(world, { prompt: "", command })));
		assert.deepEqual({ state: run.state, note: run.note }, { state, note });
	});
}

it("stops a command with its run", async () => {
	const world = await started();
	const command = "sleep 6; touch late";
	const routine = await save(world, "once", draftIn(world, { prompt: "", command }));
	const [run] = await runsWhen(world, routine, ([first]) => first?.state === "running");
	await withRules(world, routine, async (rules, ctx) => rules.halt({ run: must(run).run }, ctx));
	assert.equal((await runEnds(world, routine)).state, "stopped");

	await new Promise((done) => {
		setTimeout(done, 7000);
	});

	assert.equal(existsSync(join(world.folder, "late")), false);
});

it("doesn't run a command again after a restart in its middle", async () => {
	const world = await started();
	const command = "echo ran >> times; sleep 60";
	const routine = await save(world, "once", draftIn(world, { prompt: "", command }));
	await runsWhen(world, routine, ([first]) => first?.state === "running");
	world.server = await world.server.restart(context);
	const run = await runEnds(world, routine);

	assert.deepEqual(
		{ state: run.state, note: run.note },
		{ state: "failed", note: "Pi restarted or updated while it ran" },
	);
});

it("has several starts, and keeps them apart when it is changed", async () => {
	const world = await started();
	const failed = { kind: "session", is: "failed" } as const;
	const daily = { kind: "weekly" as const, days: ["mon" as const], at: "08:00" };
	const draft = draftIn(world, { starts: [HOURLY, daily, failed] });
	const routine = await save(world, "on", draft);

	const labels = async (count: number): Promise<string[]> =>
		(await statusWhen(world, routine, ({ starts }) => starts.length === count)).starts
			.map(({ label }) => label)
			.sort();

	assert.deepEqual(await labels(3), ["Every hour", "Mondays at 08:00", "When a session here fails"]);
	await save(world, "keep", { ...draft, routine, starts: [failed, HOURLY] });
	assert.deepEqual(await labels(2), ["Every hour", "When a session here fails"]);
	await statusWhen(world, routine, ({ next }) => next > Date.now());
	const from = Date.now;
	Date.now = () => from() + 61 * 60_000;
	assert.equal((await runEnds(world, routine)).why, "Every hour");
});

it("turns from an agent into a command and back", async () => {
	const world = await started();
	const draft = draftIn(world);
	const routine = await save(world, "once", draft);
	await runEnds(world, routine);
	await save(world, "once", { ...draft, routine, prompt: "", command: "echo by hand" });
	assert.equal((await runEnds(world, routine, 2)).note, "by hand");
	await save(world, "once", { ...draft, routine });
	assert.equal((await runEnds(world, routine, 3)).note, "All good.");
});

it("puts what came out in the Inbox of the person it runs as, when there is something to say", async () => {
	const world = await started();
	const file = join(world.folder, "found");
	await writeFile(file, "");

	const change: Partial<Draft> = {
		prompt: "",
		command: "cat found",
		tells: INBOX,
		blanks: [{ ...REPO, value: "acme/shop" }],
	};

	const routine = await save(world, "once", draftIn(world, change));
	assert.equal((await runEnds(world, routine)).note, "");

	await writeFile(file, "Two wait.\nStart with 41.");
	await runWith(world, routine, []);
	await runEnds(world, routine, 2);
	const { request, input } = await asked(world);

	assert.deepEqual(
		{ ...(input as object), workedMs: 0 },
		{
			routine,
			name: "Release check",
			state: "done",
			note: "Start with 41.",
			report: "```\nTwo wait.\nStart with 41.\n```",
			values: [{ label: "Repository", value: "acme/shop" }],
			session: null,
			workedMs: 0,
			cost: 0,
		},
	);

	await answer(world, request, "seen");
	const [run] = await runsWhen(world, routine, (runs) => runs.every(({ told }) => told));
	assert.equal(must(run).report, "");
	assert.deepEqual(world.server.errors, []);
});

it("puts all of what an agent answered in the Inbox, not only its first line", async () => {
	const world = await started(["Two wait.\n\n- 41\n- 42"]);
	const routine = await save(world, "once", draftIn(world, { tells: INBOX }));
	assert.equal((await runEnds(world, routine)).note, "Two wait.");
	const { input } = await asked(world);
	assert.equal((input as { readonly report: string }).report, "Two wait.\n\n- 41\n- 42");
	assert.deepEqual(world.server.errors, []);
});

it("tells a session, whose agent goes on with it", async () => {
	const world = await started(["Hello.", "I read it."]);
	const session = await chat(world);
	await talkWith(world, session, "Hello.");
	const tells = { to: { kind: "session", session }, when: "news" } as const;
	await save(world, "once", draftIn(world, { prompt: "", command: "echo The build is red", tells }));
	const talk = await talkWith(world, session, "I read it.");
	assert.match(talk, /A run of the routine "Release check" is done\./);
	assert.match(talk, /The build is red/);
});

it("doesn't tell a session its person may not write to", async () => {
	const world = await started();
	const ana = await person(world.server, { name: "Ana", in: [world.place], role: "editor" }, context);
	const session = await chat(world, world.owner, false);
	const tells = { to: { kind: "session", session }, when: "always" } as const;
	await assert.rejects(save(world, "once", draftIn(world, { tells }), ana), /may not write to the session/);
});

it("is started by an agent that hears how it ended, when it may be", async () => {
	const values = [{ key: "repo", value: "acme/api" }];

	const world = await started([
		callAnswer("codemode", {
			code: `const out = []; for (const { routine, name } of await tools.pedroklein__routines__desk__list({})) {
				await tools.pedroklein__routines__desk__run({ routine, values: ${JSON.stringify(values)} })
					.then(() => out.push(name + " starts"), (error) => out.push(name + " NO " + error)); } return out.join("\\n");`,
		}),
		"Started.",
		"Heard.",
	]);

	const command = 'echo "$repo is fine"';
	const draft = draftIn(world, { prompt: "", command, blanks: [REPO] });
	const open = await save(world, "on", { ...draft, name: "Open", callable: true });
	await save(world, "on", { ...draft, name: "Closed" });
	const other = await chat(world);
	const talk = await talkWith(world, other, "Heard.");
	assert.match(talk, /Closed NO .*only while it is on and says so/);
	assert.match(talk, /A run of the routine "Open" is done\.\nRepository: acme\/api/);
	assert.match(talk, /acme\/api is fine/);
	assert.match((await runEnds(world, open)).why, /^An agent in .* asked$/);
});

it("keeps a person's templates, one a name, and nobody else's", async () => {
	const world = await started();
	const { place: _place, zone: _zone, ...rest } = draftIn(world);

	const template: Template = {
		...rest,
		format: "pi-routine/1",
		about: "Looks",
		starts: [HOURLY],
		tells: { to: "inbox", when: "news" },
	};

	await as(world, world.owner, async (ctx) => {
		const making = await ctx.get(Making, {});
		await making.keep({ template, lent: false }, ctx);
		await making.keep({ template: { ...template, about: "Looks again" }, lent: false }, ctx);
		const [kept, ...more] = await until(making.kept, (all) => all[0]?.template.about === "Looks again", ctx);
		assert.deepEqual([kept?.template.name, more.length], ["Release check", 0]);
	});

	const ana = await person(world.server, { name: "Ana", in: [world.place], role: "editor" }, context);

	await as(world, ana, async (ctx) => {
		assert.deepEqual((await ctx.get(Making, {})).kept.value, []);
	});

	await as(world, world.owner, async (ctx) => {
		const making = await ctx.get(Making, {});
		const [kept] = await until(making.kept, (all) => all.length > 0, ctx);
		await making.drop({ id: must(kept).id }, ctx);
		await until(making.kept, (all) => all.length === 0, ctx);
	});
});
