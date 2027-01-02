// A coordinator and its threads in real sessions, with scripted models and no other plugin.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, readFile, realpath, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, it } from "node:test";
import { setTimeout } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import {
	BACKGROUND_CONTEXT as context,
	type SessionId,
	sessionOf,
	Workspace,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import { makeThing, Things } from "@earendil-works/pi-roam/v1/server";
import { callAnswer, person, testHarness } from "@earendil-works/pi-roam/v1/testing";
import { fauxAssistantMessage, fauxText, fauxToolCall } from "@earendil-works/pi-roam/v1/worker";
import { Desk } from "../contract.ts";
import {
	addDesk,
	answerFirst,
	answersWith,
	as,
	chat,
	endWorld,
	locationOf,
	manage,
	must,
	newWorld,
	PLUGINS,
	say,
	script,
	sessionCalled,
	start,
	talkWith,
	type World,
} from "./world.ts";

let w: World | undefined;

const started = async (...args: Parameters<typeof newWorld>): Promise<World> => {
	w = await newWorld(...args);

	return w;
};

afterEach(async () => {
	if (w !== undefined) {
		await endWorld(w);
		w = undefined;
	}
});

const ASK = fileURLToPath(new URL("../../ask/", import.meta.url));

const STORE = {
	label: "Store",
	prompt: "Where should sessions live?",
	type: "single",
	options: [{ label: "Postgres" }, { label: "Redis" }],
};

const task = (name: string) => ({ name, task: `Do ${name}.` });
const count = (text: string, part: string): number => text.split(part).length - 1;

it("starts a thread and is told once what it answered", async () => {
	const world = await started(["Fixed the login."], [script(start(task("Fix login"))), "Started.", "All done."]);

	await say(world, world.session, "Fix the login.");
	const talk = await talkWith(world, world.session, "All done.");
	assert.match(talk, /Thread "Fix login" \(\S+\) answered\.\n<report>\nFixed the login\.\n<\/report>/);
	assert.doesNotMatch(talk, /said-by-people-there>\n/);
	const thread = await talkWith(world, await sessionCalled(world, "Fix login"), "Fixed the login.");
	assert.match(thread, /<task>\nDo Fix login\.\n<\/task>/);
	assert.deepEqual(world.server.errors, []);
});

it("hears what a person says to a thread, also after a restart, and never the same twice", async () => {
	const world = await started(
		["First.", "Second."],
		[script(start(task("T"))), "Started.", "Heard one.", "Heard two."],
	);

	await say(world, world.session, "Go.");
	await talkWith(world, world.session, "Heard one.");
	world.server = await world.server.restart(context);
	await say(world, await sessionCalled(world, "T"), "Use tabs, please.");
	const talk = await talkWith(world, world.session, "Heard two.");
	assert.equal(count(talk, "<report>\nFirst."), 1);
	assert.equal(count(talk, "<report>\nSecond."), 1);
	assert.match(talk, /<said-by-people-there>\n.*: Use tabs, please\.\n<\/said-by-people-there>/);
	assert.deepEqual(world.server.errors, []);
});

it("lets no more than four threads work at once", async () => {
	const world = await started(
		[callAnswer("bash", { command: "sleep 15" })],
		[script(...["A", "B", "C", "D", "E"].map((name) => start(task(name)))), "Waiting."],
	);

	await say(world, world.session, "Go.");
	const talk = await talkWith(world, world.session, "Waiting.");
	assert.equal(count(talk, "ok {"), 4);
	assert.match(talk, /NO .*4 threads work already/);
});

it("says that a thread waits for a person, and what they answered", async () => {
	const world = await started(
		[
			script(`tools.pedroklein__ask__tools__ask(${JSON.stringify({ questions: [STORE] })})`),
			"I asked.",
			"Took Redis.",
		],
		[script(start(task("Store"))), "Started.", "Heard.", "Heard more."],
		{ plugins: [ASK] },
	);

	await say(world, world.session, "Go.");
	const thread = await sessionCalled(world, "Store");
	await talkWith(world, world.session, "Heard.");
	await answerFirst(world, { answers: [{ picked: ["Redis"] }] });
	await talkWith(world, thread, "Took Redis.");
	const talk = await talkWith(world, world.session, "Heard more.");
	assert.match(talk, /Thread "Store" \(\S+\) waits for a person's answer\.\n<report>\nI asked\./);

	assert.match(
		talk,
		new RegExp(
			`<report>\\nTook Redis\\.\\n</report>\\n<said-by-people-there>\\n.*${world.owner.name}:\\n- Store: Redis\\n`,
		),
	);

	assert.deepEqual(world.server.errors, []);
});

it("says why a thread failed", async () => {
	const http = createServer((request, response) => {
		request.resume();
		response.writeHead(400, { "content-type": "application/json" });
		response.end(JSON.stringify({ error: { message: "You exceeded your quota." } }));
	});

	http.listen(0, "127.0.0.1");
	await once(http, "listening");
	const baseUrl = `http://127.0.0.1:${String((http.address() as AddressInfo).port)}`;

	const world = await started({ baseUrl }, [script(start(task("T"))), "Started.", "Heard."]);
	await say(world, world.session, "Go.");

	assert.match(
		await talkWith(world, world.session, "Heard."),
		/Thread "T" \(\S+\) failed\.\n<report>\n.*You exceeded your quota\./,
	);

	http.close();
});

it("starts a thread on a repo in a new worktree of it, or in the folder it names", async () => {
	const folder = await realpath(await mkdtemp(join(tmpdir(), "northwind-")));
	const shell = join(folder, "shell");
	await writeFile(shell, `#!/bin/sh\necho "$2" >> ${folder}/asked\necho '{"path": "${folder}"}'\n`, { mode: 0o755 });
	process.env["SHELL"] = shell;

	const world = await started(
		[callAnswer("bash", { command: "pwd" }), "Done."],
		[
			script(
				start({ ...task("Fix login!"), repo: "mailer" }),
				start({ ...task("Read"), folder }),
				start({ ...task("Both"), repo: "mailer", folder: "/tmp" }),
			),
			"Started.",
		],
	);

	await say(world, world.session, "Go.");
	const talk = await talkWith(world, world.session, "Started.");
	assert.match(talk, /ok .*"repo":"mailer","branch":"thread\/fix-login"/);
	assert.ok(talk.includes(`"branch":"thread/fix-login","folder":"${folder}"`));
	assert.match(talk, /NO .*Give `repo` or `folder`, not both/);
	assert.equal(await readFile(join(folder, "asked"), "utf8"), "repos wt -r 'mailer' 'thread/fix-login' --json\n");

	for (const name of ["Fix login!", "Read"]) {
		const thread = await talkWith(world, await sessionCalled(world, name), "Done.");
		assert.match(thread, new RegExp(`pi.tool-result: ${folder}`));
		assert.equal(thread.includes("Work in the folder you start in"), name === "Read");
	}

	await rm(folder, { recursive: true });
});

it("starts threads in the sandbox that sessions of the place start in, and says when a folder isn't there", async () => {
	const folder = await realpath(await mkdtemp(join(tmpdir(), "northwind-")));

	const world = await started(
		["Done."],
		[
			script(start({ ...task("There"), folder }), start({ ...task("Missing"), folder: "/nowhere/northwind" })),
			"Started.",
			withThreads(`return await ${ARCHIVE}.then(() => "ok", (e) => "NO " + e);`),
			"Left it.",
		],
		{ sandboxed: true },
	);

	await say(world, world.session, "Go.");
	const talk = await talkWith(world, world.session, "Left it.");
	assert.match(talk, /NO .*\/nowhere\/northwind.* the machine that sessions here start on/);
	assert.match(talk, /NO .*"There" has work that isn't merged/);
	const usual = await locationOf(world, world.session);
	assert.deepEqual(await locationOf(world, await sessionCalled(world, "There")), { ...usual, folder });
	await rm(folder, { recursive: true });
});

it("follows a person's own session once they let it report, from then on", async () => {
	const world = await started(["Before.", "After."], ["Heard."]);
	const mine = await chat(world, "Mine");
	await say(world, mine, "One.");
	await talkWith(world, mine, "Before.");
	await manage(world, world.owner, async (desk, ctx) => desk.follow({ session: mine }, ctx));
	await say(world, mine, "Two.");
	const talk = await talkWith(world, world.session, "Heard.");
	assert.doesNotMatch(talk, /Before\./);
	assert.match(talk, /Thread "Mine" .*\n<report>\nAfter\./);
	assert.match(talk, /: Two\.\n/);
	await assert.rejects(manage(world, world.owner, async (desk, ctx) => desk.follow({ session: world.session }, ctx)));
});

/** An answer that runs `code`, which has the coordinator's threads as `threads`. */
const withThreads = (code: string): string =>
	callAnswer("codemode", { code: `const threads = await tools.list_threads({});\n${code}` });

const ARCHIVE = "tools.archive_threads({ sessions: threads.map((each) => each.session) })";

const setArchived = async (world: World, session: SessionId, archived: boolean): Promise<unknown> =>
	as(world, world.owner, async (ctx) => {
		const move = withTicks(await ctx.get(Workspace, { workspace: world.place }), "move");

		return must(move).archiveWorkspace({ workspace: session, archived }, ctx);
	});

it("archives a finished thread, and brings it back with more work for it, also after a restart", async () => {
	const world = await started(
		["First.", "Second."],
		[
			script(start(task("T"))),
			"Started.",
			"Heard one.",
			withThreads(
				`return [await ${ARCHIVE}, await tools.list_threads({}), await tools.list_threads({ archived: true })];`,
			),
			"Put away.",
			callAnswer("codemode", {
				code: `const [{ session }] = await tools.list_threads({ archived: true });
return await tools.tell_thread({ session, message: "One more thing." });`,
			}),
			"Told it.",
			"Heard two.",
		],
	);

	await say(world, world.session, "Go.");
	await talkWith(world, world.session, "Heard one.");
	const thread = await sessionCalled(world, "T");
	await say(world, world.session, "It's fine.");
	const away = await talkWith(world, world.session, "Put away.");
	assert.match(away, /"names":\s*\[\s*"T"\s*\]/);
	assert.match(away, /"task":\s*"Do T\."/);
	assert.doesNotMatch(away, /"state"/);
	await assert.rejects(as(world, world.owner, async (ctx) => ctx.get(Workspace, { workspace: thread })));
	world.server = await world.server.restart(context);
	await say(world, world.session, "One more thing.");
	const talk = await talkWith(world, world.session, "Heard two.");
	assert.match(talk, /"broughtBack":\s*true/);
	assert.equal(count(talk, "<report>\nSecond."), 1);
	assert.match(await talkWith(world, thread, "Second."), /First\.\n.*One more thing\./);
	assert.deepEqual(world.server.errors, []);
});

it("hears a thread that a person brought back after a restart", async () => {
	const world = await started(
		["First.", "Second."],
		[script(start(task("T"))), "Started.", "Heard one.", "Heard two."],
	);

	await say(world, world.session, "Go.");
	await talkWith(world, world.session, "Heard one.");
	const thread = await sessionCalled(world, "T");
	await setArchived(world, thread, true);

	world.server = await world.server.restart(context);
	await setTimeout(1000);
	await setArchived(world, thread, false);
	await say(world, thread, "More.");

	assert.match(await talkWith(world, world.session, "Heard two."), /<report>\nSecond\./);
	assert.deepEqual(world.server.errors, []);
});

it("doesn't archive a thread that works, and doesn't bring one back without its folder", async () => {
	const folder = await mkdtemp(join(tmpdir(), "northwind-"));

	const world = await started(
		[callAnswer("bash", { command: "sleep 3" }), "Done."],
		[
			script(start({ ...task("T"), folder })),
			withThreads(`return await ${ARCHIVE}.then(() => "ok", (e) => "NO " + e);`),
			"Tried.",
			withThreads(`await ${ARCHIVE};`),
			callAnswer("codemode", {
				code: `const [{ session }] = await tools.list_threads({ archived: true });
return await tools.tell_thread({ session, message: "More." }).then(() => "ok", (e) => "NO " + e);`,
			}),
			"Tried again.",
		],
	);

	await say(world, world.session, "Go.");
	assert.match(await talkWith(world, world.session, "Tried."), /NO .*"T" works now/);
	await rm(folder, { recursive: true });
	assert.match(await talkWith(world, world.session, "Tried again."), /NO .*northwind-\S+ can't be used/);
});

it("archives a thread with unmerged work only once a person said that it is fine", async () => {
	const folder = await mkdtemp(join(tmpdir(), "northwind-"));

	const git = (...args: readonly string[]) =>
		execFileSync("git", ["-C", folder, "-c", "user.name=Ana", "-c", "user.email=ana@example.com", ...args]);

	git("init", "-q", "-b", "main");
	git("commit", "-q", "--allow-empty", "-m", "start");
	git("checkout", "-q", "-b", "fix");
	await writeFile(join(folder, "price.ts"), "1");
	git("add", ".");
	git("commit", "-q", "-m", "one");
	await writeFile(join(folder, "price.ts"), "2");
	git("commit", "-qam", "two");

	const archive = (said?: string): string =>
		withThreads(
			`return await tools.archive_threads({ sessions: threads.map((each) => each.session), said: ${JSON.stringify(said)} }).then((x) => "ok " + JSON.stringify(x), (e) => "NO " + e);`,
		);

	const world = await started(
		["Done.", "Done again."],
		[
			script(start({ ...task("T"), folder })),
			"Started.",
			archive(),
			archive("Fix it, it is fine by me"),
			"Left it.",
			archive("fine by me"),
			"Put away.",
			callAnswer("codemode", {
				code: `const [{ session }] = await tools.list_threads({ archived: true });
return await tools.tell_thread({ session, message: "More." });`,
			}),
			"Told it.",
			archive(),
			"Put away again.",
		],
	);

	await say(world, world.session, "Fix it, it is fine by me.");
	const left = await talkWith(world, world.session, "Left it.");
	assert.match(left, /NO .*"T" has work that isn't merged/);
	assert.match(left, /NO .*No person wrote that here/);
	await say(world, world.session, "That's  fine by me.");
	assert.match(await talkWith(world, world.session, "Put away."), /ok \{"names":\["T"\]\}/);
	git("checkout", "-q", "main");
	git("merge", "-q", "--squash", "fix");
	git("commit", "-q", "-m", "squashed");
	git("checkout", "-q", "fix");
	await say(world, world.session, "Once more.");
	const again = await talkWith(world, world.session, "Put away again.");
	assert.equal(count(again, 'ok {"names":["T"]}'), 2);
	await rm(folder, { recursive: true });
});

it("keeps a private coordinator's threads private", async () => {
	const world = await started(["Done."], [script(start(task("T"))), "Started.", "Heard."], {
		shared: false,
	});

	const ann = await person(world.server, { name: "Ann", in: [world.place] }, context);
	await say(world, world.session, "Go.");
	await talkWith(world, world.session, "Heard.");
	const thread = await sessionCalled(world, "T");
	await assert.rejects(as(world, ann, async (ctx) => ctx.get(Workspace, { workspace: thread })));
});

it("tells a coordinator's main agent how it works, and no other session", async (t) => {
	const { server, owner } = await started(["unused"], ["unused"]);
	const h = await testHarness(server, { plugins: [PLUGINS[0]], settings: "agent thing" }, context);
	t.after(async () => h.close(context));
	h.respond([fauxAssistantMessage([fauxText("Hi.")])]);
	await h.ask("Hello.", context);
	assert.equal(h.sections().get("pedroklein-coordinator"), undefined);
	await addDesk(server, owner, sessionOf(h.workspace));
	h.respond([fauxAssistantMessage([fauxText("Hi.")])]);
	await h.ask("Hello again.", context);
	assert.match(h.sections().get("pedroklein-coordinator") ?? "", /You are the coordinator of this place/);
});

it("starts a thread for a call with a long id", async () => {
	const { server, owner } = await started(["unused"], ["unused"]);
	const h = await testHarness(server, { plugins: [PLUGINS[0]], settings: "agent thing" }, context);

	try {
		await addDesk(server, owner, sessionOf(h.workspace));
		const call = fauxToolCall("start_thread", task("Fix login"), { id: "x".repeat(300) });
		h.respond([fauxAssistantMessage([call], { stopReason: "toolUse" }), fauxAssistantMessage([fauxText("Ok.")])]);
		await h.ask("Fix the login.", context);
		assert.match(JSON.stringify(h.results()), /Do Fix login\./);
	} finally {
		await h.close(context);
	}
});

it("is made only in a session, and only its own agents run threads", async () => {
	const world = await started(["unused"], ["unused"]);
	const other = await chat(world, "Other");
	await answersWith(world, other, [script(start(task("X"))), "Tried."]);
	await say(world, other, "Go.");
	assert.doesNotMatch(await talkWith(world, other, "Tried."), /ok \{/);
	const by = { kind: "person", person: world.owner.person } as const;

	await assert.rejects(
		world.server.host.root(
			async (ctx) =>
				makeThing(
					await ctx.get(Things, {}),
					Desk,
					{ workspace: world.place, name: "Coordinator", input: {}, by },
					ctx,
				),
			context,
		),
		/A coordinator is a session/,
	);
});
