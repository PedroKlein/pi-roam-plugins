// Routines as agents meet them: what a run may use and remember, the draft a person turns on, and a session's wake-ups.
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { realpath } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, it } from "node:test";
import { setTimeout } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import {
	BACKGROUND_CONTEXT as context,
	type IdOf,
	idOf,
	type SessionId,
	ThingsList,
	until,
	Workspace,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import { callAnswer, person } from "@earendil-works/pi-roam/v1/testing";
import { type Draft, Making, type Template, WakeUp } from "../contract.ts";
import { SHIPPED } from "../src/templates.ts";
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
	runNow,
	save,
	statusWhen,
	talkWith,
	type World,
	withRules,
} from "./world.ts";

type Client = Parameters<Parameters<typeof as>[2]>[0];
type WakeUpId = IdOf<typeof WakeUp>;

const WEB = fileURLToPath(new URL("../../web/", import.meta.url));
let w: World | undefined;

const started = async (script: readonly string[]): Promise<World> => {
	w = await newWorld(script);

	return w;
};

afterEach(async () => {
	if (w !== undefined) {
		await endWorld(w);
		w = undefined;
	}
});

const call = (tool: string, args: object): string => `tools.pedroklein__routines__${tool}(${JSON.stringify(args)})`;

/** One model answer that makes `calls` in code mode and prints what each came to. */
const script = (...calls: readonly string[]): string =>
	callAnswer("codemode", {
		code: [
			"const out = [];",
			...calls.map(
				(each) =>
					`out.push(await Promise.resolve().then(() => ${each}).then((x) => "ok " + JSON.stringify(x), (e) => "NO " + e));`,
			),
			'return out.join("\\n");',
		].join("\n"),
	});

const bash = (command: string): string => `tools.bash(${JSON.stringify({ command })})`;

/** The talk of the one run of `draft`. */
const runOf = async (world: World, draft: Partial<Draft>, last = "Bye."): Promise<string> => {
	const run = await runEnds(world, await save(world, "once", draftIn(world, draft)));

	return talkWith(world, must(run.session), last);
};

it("lets a run only read unless it says more", async () => {
	const world = await started([
		script(bash("touch leak"), 'tools.write({ path: "leak", content: "x" })', "tools.pi__subagents__tools__list({})"),
		callAnswer("bash", { command: "touch leak" }),
		callAnswer("read", { path: "none.txt" }),
		"Bye.",
	]);

	const talk = await runOf(world, {});
	assert.equal(existsSync(join(world.folder, "leak")), false);
	assert.equal(talk.match(/may not use bash/g)?.length, 2);
	assert.match(talk, /may not use write/);
	assert.match(talk, /may not use pi__subagents__tools__list/);
	assert.doesNotMatch(talk, /may not use read/);
});

it("lets a run write files when it says so, and use the tools its template names", async () => {
	const { tools } = must(SHIPPED.find(({ name }) => name === "New major versions"));
	const read = 'tools.pedroklein__web__web__read({ urls: ["http://127.0.0.1:1/"] })';

	w = await newWorld(
		[script('tools.write({ path: "made", content: "x" })', bash("touch leak"), read), "Bye."],
		undefined,
		[WEB],
	);

	const talk = await runOf(w, { level: "edit", tools });
	assert.equal(existsSync(join(w.folder, "made")), true);
	assert.match(talk, /may not use bash/);
	assert.match(talk, /It is a private address/);
});

it("runs commands, but never a banned one, however it is written", async () => {
	const banned = [
		"git push",
		"git -C . push origin main",
		"cd . && git push",
		"sudo git push",
		"GIT_TRACE=1 git push",
		"echo $(git push)",
		"bash -c 'git push'",
	];

	const world = await started([script(bash("touch ran"), ...banned.map(bash), bash("echo git-push")), "Bye."]);
	const talk = await runOf(world, { level: "commands", bans: ["git push"] });
	assert.equal(existsSync(join(world.folder, "ran")), true);
	assert.equal(talk.match(/`git push` is banned/g)?.length, banned.length);
	assert.match(talk, /git-push/);
});

it("gives a run's note to the next one, when it has a memory", async () => {
	const world = await started([script(call("rules__remember", { notes: "Last seen: 1.12.0" })), "Bye."]);
	const routine = await save(world, "once", draftIn(world, { memory: true }));
	await runEnds(world, routine);

	await withRules(world, routine, async (rules, ctx) => {
		await until(rules.notes, (notes) => notes === "Last seen: 1.12.0", ctx);
		await rules.remember({ notes: "Last seen: 1.13.0" }, ctx);
	});

	await runNow(world, routine);
	const { session } = await runEnds(world, routine, 2);
	assert.match(await talkWith(world, must(session), "Bye."), /Last seen: 1\.13\.0/);
});

it("keeps no note without a memory", async () => {
	const world = await started([script(call("rules__remember", { notes: "x" })), "Bye."]);
	assert.match(await runOf(world, {}), /keeps no memory/);
});

const DRAFT = {
	name: "Release check",
	starts: [{ kind: "weekly", days: ["mon"], at: "08:00" }],
	zone: "Europe/Berlin",
	prompt: "Check for a new release.",
	level: "commands",
	bans: ["git push"],
	needs: "It runs npm view.",
};

it("shows agents all that the tools on routines say", async () => {
	const code = 'const all = await api("pedroklein__routines__desk"); return "cut: " + all.includes("…");';
	const world = await started([callAnswer("codemode", { code }), "Bye."]);
	assert.match(await talkWith(world, await chat(world), "Bye."), /cut: false/, "Code mode cuts at 6,000 characters");
});

it("makes what a person made of an agent's draft, as that person, and tells the agent", async () => {
	const world = await started([script(call("desk__draft", DRAFT)), "Drafted.", "Good.", "Bye."]);
	const ana = await person(world.server, { name: "Ana", in: [world.place], role: "editor" }, context);
	const session = await chat(world);
	assert.match(await talkWith(world, session, "Drafted."), /ok .*"next":\["20/);

	const { request, input } = await asked(world, ana);
	const tells = { to: { kind: "inbox" }, when: "news" } as const;
	const draft = draftIn(world, { ...(DRAFT as Partial<Draft>), tells });
	assert.deepEqual(input, draft);
	await answer(world, request, { how: "on", draft: { ...draft, name: "Monday check", level: "read" } }, ana);

	const talk = await talkWith(world, session, "Good.");
	const routine = /Ana turned it on\. The routine's id is (\S+)\./.exec(talk)?.[1] as typeof world.place;
	const status = await statusWhen(world, routine, ({ next }) => next > 0);
	assert.equal(status.as.name, "Ana");
	assert.equal(status.starts[0]?.label, "Mondays at 08:00");

	await withRules(world, routine, async (rules, ctx) => {
		assert.deepEqual(
			{ level: rules.setup.value.level, bans: rules.setup.value.bans },
			{ level: "read", bans: ["git push"] },
		);

		assert.equal((await ctx.get(Workspace, { workspace: routine })).info.value.name, "Monday check");
	});
});

it("makes nothing of a draft a person doesn't want, also after a restart", async () => {
	const world = await started([script(call("desk__draft", DRAFT)), "Drafted.", "Fine."]);
	const session = await chat(world);
	await talkWith(world, session, "Drafted.");
	const { request } = await asked(world);
	world.server = await world.server.restart(context);
	await answer(world, request, null);
	assert.match(await talkWith(world, session, "Fine."), /"Release check" was not turned on/);
});

it("refuses a draft whose time has passed or is none", async () => {
	const at = (when: object, zone = "UTC"): string => call("desk__draft", { ...DRAFT, starts: [when], zone });

	const world = await started([
		script(
			at({ kind: "once", date: "2020-01-01", at: "08:00" }),
			at({ kind: "once", date: "2027-02-30", at: "08:00" }),
			at({ kind: "weekly", days: ["mon"], at: "08:00" }, "Mars/Base"),
		),
		"Bye.",
	]);

	const talk = await talkWith(world, await chat(world), "Bye.");
	assert.match(talk, /has passed/);
	assert.match(talk, /2027-02-30 is no date/);
	assert.match(talk, /Mars\/Base is no time zone/);
});

it("drafts from a template another plugin brings, with what the agent knows filled in", async () => {
	const template = "Sum up new papers";

	const world = await started([
		script(
			call("desk__templates", {}),
			call("desk__draft", { template, values: [{ key: "topic", value: "x" }] }),
			call("desk__draft", { template: "Nothing" }),
			call("desk__draft", { template, values: [{ key: "reader", value: "Ana" }], name: "Papers for Ana" }),
		),
		"Drafted.",
	]);

	const talk = await talkWith(world, await chat(world), "Drafted.");
	assert.match(talk, /"id":"Sum up new papers"/);
	assert.match(talk, /"id":"Review my pull requests"/);
	assert.match(talk, /NO .*It has no blank "topic"/);
	assert.match(talk, /NO .*There is no such template/);

	const { input } = await asked(world);
	const draft = input as Draft;
	assert.equal(draft.name, "Papers for Ana");
	assert.equal(draft.prompt, "Sum up the new papers in {{folder}} for {{reader}}.");

	assert.deepEqual(
		draft.blanks.map(({ value }) => value),
		["papers", "Ana"],
	);

	assert.deepEqual(draft.starts, [{ kind: "every", minutes: 60 }]);
});

it("drafts a routine for another folder, on a machine that is there", async () => {
	const draft = { name: "Papers", prompt: "Read them.", starts: [] };

	const world = await started([
		script(
			call("desk__draft", { ...draft, at: { folder: "/nowhere/at/all" } }),
			call("desk__draft", { ...draft, at: { folder: tmpdir(), machine: "attic" } }),
			call("desk__draft", { ...draft, at: { folder: tmpdir() } }),
		),
		"Drafted.",
	]);

	const talk = await talkWith(world, await chat(world), "Drafted.");
	assert.match(talk, /NO .*nowhere/);
	assert.match(talk, /NO .*You can work on no such machine. Those here: This device/);
	assert.equal(((await asked(world)).input as Draft).at?.folder, await realpath(tmpdir()));
});

it("offers agents a person's own template only once that person lends it", async () => {
	const world = await started([script(call("desk__templates", {})), "Bye."]);
	const { place: _place, zone: _zone, ...rest } = draftIn(world, { name: "Mine" });

	const template: Template = {
		...rest,
		format: "pi-routine/1",
		about: "",
		starts: [],
		tells: { to: "inbox", when: "news" },
	};

	await as(world, world.owner, async (ctx) => (await ctx.get(Making, {})).keep({ template, lent: false }, ctx));
	assert.doesNotMatch(await talkWith(world, await chat(world), "Bye."), /"name":"Mine"/);

	await as(world, world.owner, async (ctx) => {
		const making = await ctx.get(Making, {});
		const [kept] = await until(making.kept, (all) => all.length > 0, ctx);
		await making.lend({ id: must(kept).id, lent: true }, ctx);
	});

	assert.match(await talkWith(world, await chat(world), "Bye."), /"name":"Mine"/);
});

it("tells agents which routines they may start, and a run nothing of them", async () => {
	const world = await started(["Bye."]);
	const blanks = [{ key: "repo", label: "Repository", choices: [], value: "", ask: true }];
	const open = await save(world, "on", draftIn(world, { name: "Open", callable: true, blanks }));
	await save(world, "on", draftIn(world, { name: "Closed" }));
	const talk = await talkWith(world, await chat(world), "Bye.");
	const start = `desk__run({ routine: "${open}", values: [{ key: "repo", value: "<Repository>" }] })`;
	assert.ok(talk.replaceAll('\\"', '"').includes(start));
	assert.doesNotMatch(talk, /- Closed/);
	const { session } = await runEnds(world, await save(world, "once", draftIn(world, { name: "Third" })));
	assert.doesNotMatch(await talkWith(world, must(session), "Bye."), /Routines of this place/);
});

it("lists the routines of the place to its agents, with the draft to change", async () => {
	const world = await started([script(call("desk__list", {})), "Bye."]);

	const routine = await save(
		world,
		"once",
		draftIn(world, { starts: [{ kind: "every", minutes: 60 }], needs: "It asks npm." }),
	);

	await runEnds(world, routine);
	const talk = await talkWith(world, await chat(world), "Bye.");
	const line = /ok (\[.*\])/.exec(talk)?.[1] ?? "[]";
	const [listed] = JSON.parse(line) as { routine: string; on: boolean; starts: string; last: string; draft: Draft }[];

	assert.deepEqual(listed, {
		routine,
		name: "Release check",
		on: false,
		starts: "Every hour",
		last: "done: Bye.",
		draft: draftIn(world, { routine, starts: [{ kind: "every", minutes: 60 }], needs: "It asks npm." }),
	});
});

it("drafts a change of a routine with only what its agent says, and a way back for each approval", async () => {
	const steps: Draft["steps"] = [
		{ kind: "agent", name: "Write", prompt: "Write the changelog." },
		{ kind: "approval", name: "Good?" },
		{ kind: "command", name: "Keep", command: "echo kept" },
		{ kind: "approval", name: "Send it?", back: "Write" },
	];

	const change = JSON.stringify({ steps, check: null });

	const world = await started([
		script(
			`tools.pedroklein__routines__desk__list({}).then(([{ routine }]) => tools.pedroklein__routines__desk__draft({ routine, ...${change} }))`,
		),
		"Drafted.",
	]);

	const before = draftIn(world, {
		starts: [{ kind: "every", minutes: 60 }],
		check: { command: "git log -1", changed: true },
		failures: 5,
		tells: { to: { kind: "nobody" }, when: "always" },
		needs: "It reads the history.",
	});

	const routine = await save(world, "keep", before);
	await talkWith(world, await chat(world), "Drafted.");
	const { check: _check, ...rest } = before;

	assert.deepEqual((await asked(world)).input, {
		...rest,
		routine,
		prompt: "",
		steps: steps.map((step) => (step.name === "Good?" ? { ...step, back: "Write" } : step)),
	});
});

it("lists a routine of several steps with all of them", async () => {
	const world = await started([script(call("desk__list", {})), "Bye."]);

	const steps: Draft["steps"] = [
		{ kind: "command", name: "Count", command: "echo 3" },
		{ kind: "approval", name: "Enough?", back: "Count" },
	];

	await save(world, "keep", draftIn(world, { prompt: "", steps }));
	const talk = await talkWith(world, await chat(world), "Bye.");
	const [listed] = JSON.parse(/ok (\[.*\])/.exec(talk)?.[1] ?? "[]") as { draft: Draft }[];
	assert.deepEqual(listed?.draft.steps, steps);
});

const wakesOf = async (world: World, session: SessionId, count: number) =>
	as(world, world.owner, async (ctx) => {
		const { list } = await ctx.get(ThingsList, { workspace: session, kind: WakeUp.name, from: "here" });
		const { rows } = await until(list, (all) => all.rows.length === count, ctx);

		return rows.flatMap((row) => idOf(WakeUp, row) ?? []);
	});

const changeable = async (session: SessionId, thing: WakeUpId, ctx: Client) =>
	withTicks(await ctx.get(WakeUp.contract, { workspace: session, thing }), "change");

const onWake = async <T>(
	world: World,
	session: SessionId,
	work: (wake: NonNullable<Awaited<ReturnType<typeof changeable>>>, ctx: Client) => Promise<T>,
): Promise<T> => {
	const [thing] = await wakesOf(world, session, 1);

	return as(world, world.owner, async (ctx) => {
		const wake = thing === undefined ? undefined : await changeable(session, thing, ctx);

		if (wake === undefined) {
			throw new Error("no wake-up");
		}

		return work(wake, ctx);
	});
};

const later = (minutes: number, hours?: number): string =>
	script(call("wake-up__later".replace("-", "_"), { minutes, text: "Look at the build again.", hours }));

it("wakes a session when a person says now, and is gone then", async () => {
	const world = await started([later(10), "I will look again.", "The build is green."]);
	const session = await chat(world);
	await talkWith(world, session, "I will look again.");

	await onWake(world, session, async (wake, ctx) => {
		const { at } = wake.wake.value;
		assert.ok(at > Date.now() + 9 * 60_000 && at <= Date.now() + 10 * 60_000);
		await wake.later({ minutes: 10 }, ctx);
		assert.equal((await until(wake.wake, (now) => now.at !== at, ctx)).at, at + 10 * 60_000);
		await wake.now({}, ctx);
	});

	assert.match(await talkWith(world, session, "The build is green."), /Look at the build again\./);
	await wakesOf(world, session, 0);
});

it("wakes a session by itself, also after a restart", async () => {
	const world = await started([later(1), "I will look again.", "The build is green."]);
	const session = await chat(world);
	await talkWith(world, session, "I will look again.");
	const real = Date.now;

	try {
		Date.now = () => real() + 50_000;
		world.server = await world.server.restart(context);
		await talkWith(world, session, "The build is green.");
	} finally {
		Date.now = real;
	}

	await wakesOf(world, session, 0);
});

it("comes again until it is stopped", async () => {
	const world = await started([
		later(10, 2),
		"I will look again.",
		"Still building.",
		script(call("wake_up__stop", {})),
		"The build is green.",
	]);

	const session = await chat(world);
	await talkWith(world, session, "I will look again.");
	await onWake(world, session, async (wake, ctx) => wake.now({}, ctx));
	await talkWith(world, session, "Still building.");
	await onWake(world, session, async (wake, ctx) => wake.now({}, ctx));
	await talkWith(world, session, "The build is green.");
	await wakesOf(world, session, 0);
});

it("never comes once a person stopped it", async () => {
	const world = await started([later(10), "I will look again.", "Should not come."]);
	const session = await chat(world);
	await talkWith(world, session, "I will look again.");
	await onWake(world, session, async (wake, ctx) => wake.end({}, ctx));
	await wakesOf(world, session, 0);
	await setTimeout(3000);
	assert.doesNotMatch(await talkWith(world, session, "I will look again."), /Look at the build again\.$/m);
});
