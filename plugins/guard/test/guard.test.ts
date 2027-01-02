// Guard on a real server with real session workers and a scripted model.
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { afterEach, beforeEach, it } from "node:test";
import type { GuardAnswer } from "../contract.ts";
import { World } from "./world.ts";

let world: World;

beforeEach(async () => {
	world = await World.open();
	await mkdir(join(world.folder, "data"));
});

afterEach(async () => {
	await world.close();
});

const ONCE: GuardAnswer = { decision: "once" };

const kept = (): boolean => existsSync(join(world.folder, "data"));

const bash = (command: string) => ({ tool: "bash", args: { command } });

const script = (code: string) => ({ tool: "codemode", args: { code } });

const type = (keys: readonly string[]): string =>
	`await tools.pi__terminals__tools__send({ window: "work", keys: ${JSON.stringify(keys)} });`;

const OPEN = `await tools.pi__terminals__tools__open({ name: "work" });`;

it("holds a risky command alone, until it is allowed once, and counts each answer", async () => {
	const session = await world.session([bash("echo hi > hi.txt"), bash("rm -rf data"), bash("rm -rf other")]);
	const first = await world.asked();
	assert.ok(existsSync(join(world.folder, "hi.txt")), "ran without asking");
	assert.ok(kept(), "waits");

	assert.deepEqual(
		{ command: first.input.command, rules: first.input.rules.map(({ rule }) => rule), folder: first.input.folder },
		{ command: "rm -rf data", rules: ["recursiveDelete"], folder: world.folder },
	);

	await first.answer(ONCE);
	const second = await world.asked(first.request);
	assert.ok(!kept(), "ran");
	assert.equal(second.input.command, "rm -rf other");
	await second.decline();
	assert.match(await session.done(), /A person denied this/);

	const [tally] = await world.guard((guard) => guard.read.tallies.value);
	assert.deepEqual([tally?.rule, tally?.asked, tally?.allowed], ["recursiveDelete", 2, 1]);
});

it("tells the agent why a denied command didn't run", async () => {
	const session = await world.session([bash("rm -rf data")]);
	await (await world.asked()).answer({ decision: "deny", note: "Move it to old/ instead." });
	assert.match(await session.done(), /A person denied this.*Move it to old\/ instead\./);
	assert.ok(kept());
});

it("allows a rule in this session until it is taken back or its time is over", async () => {
	const session = await world.session([
		bash("rm -rf data"),
		bash("rm -rf other"),
		"Done.",
		bash("rm -rf third"),
		bash("rm -rf fourth"),
	]);

	const asked = await world.asked();
	await asked.answer({ decision: "session" });
	await session.done();
	assert.equal(await world.waiting(), 0);

	const [pass] = await world.guard((guard) => guard.read.passes.value);
	assert.deepEqual([pass?.session, pass?.rule, pass?.by], [session.id, "recursiveDelete", world.owner.name]);

	await world.guard(async ({ edit }, ctx) => edit.takeBack({ session: session.id, rules: ["recursiveDelete"] }, ctx));
	await session.send();
	const again = await world.asked();
	assert.equal(again.input.command, "rm -rf third");
	await again.answer({ decision: "session", until: (Date.now() - 1) as NonNullable<GuardAnswer["until"]> });
	assert.equal((await world.asked(again.request)).input.command, "rm -rf fourth");
});

it("blocks without asking, and says which rule", async () => {
	await writeFile(join(world.folder, ".env"), "KEY=hunter2");
	const session = await world.session([{ tool: "read", args: { path: ".env" } }]);
	const told = await session.done();
	assert.match(told, /Guard blocks this here \(Secret files\)/);
	assert.doesNotMatch(told, /hunter2/);
	assert.equal(await world.waiting(), 0);
});

it("runs a waiting command that is allowed after the server restarted", async () => {
	const session = await world.session([bash("rm -rf data")]);
	await world.asked();
	await world.restart();
	await (await world.asked()).answer(ONCE);
	await session.done();
	assert.ok(!kept());
});

it("asks about a rule of one's own, and runs the waiting command once the rule is gone", async () => {
	await world.guard(async ({ edit }, ctx) => edit.addRule({ name: "Touch", pattern: "touch *.lock" }, ctx));
	const session = await world.session([bash("touch a.lock")]);
	const { rules } = (await world.asked()).input;

	assert.deepEqual(
		rules.map(({ name }) => name),
		["Touch"],
	);

	await world.guard(async ({ edit }, ctx) =>
		Promise.all(rules.map(async ({ rule }) => edit.removeRule({ rule }, ctx))),
	);

	await session.done();
	assert.ok(existsSync(join(world.folder, "a.lock")));
	assert.equal(await world.waiting(), 0);
});

it("holds the command a script runs, and the one it opens a terminal with", async () => {
	await world.session([
		script(`
			await tools.bash({ command: "rm -rf data" });
			return await tools.pi__terminals__tools__open({ command: "rm -rf other" });
		`),
	]);

	const first = await world.asked();
	assert.ok(kept());
	await first.answer(ONCE);
	const { input } = await world.asked(first.request);
	assert.ok(!kept());
	assert.deepEqual([input.kind, input.command], ["terminal", "rm -rf other"]);
});

it("holds a subagent's command and names the subagent", async () => {
	const code = `if ("pi__subagents__tools__spawn" in tools) {
		return JSON.stringify(await tools.pi__subagents__tools__spawn({ name: "tidy", task: "go", once: true }));
	}
	return await tools.bash({ command: "rm -rf data" });`;

	await world.session([script(code)]);
	const asked = await world.asked();
	assert.ok(kept());
	assert.equal(asked.input.subagent, "tidy");
});

it("holds the Enter that sends off a line typed over several calls", async () => {
	const session = await world.session([
		script(`${OPEN} ${type(["rm -r"])} ${type(["f dataX", "BSpace"])} ${type(["Enter"])} return "sent";`),
	]);

	const asked = await world.asked();
	assert.ok(kept());
	assert.deepEqual([asked.input.command, asked.input.terminal], ["rm -rf data", "work"]);
	await asked.answer(ONCE);
	await session.done();
	await world.until(() => !kept());
});

it("still holds a line typed in a terminal after the server restarted", async () => {
	await world.session([script(`${OPEN} ${type(["rm -rf data"])} ${type(["Enter"])} return "sent";`)]);
	await world.asked();
	await world.restart();
	const asked = await world.asked();
	assert.equal(asked.input.command, "rm -rf data");
	await asked.answer({ decision: "deny" });
	assert.ok(kept());
});

it("follows the nearest Guard alone", async () => {
	await world.guardHere({ actions: [{ rule: "recursiveDelete", action: "off" }], custom: [] });
	const session = await world.session([bash("rm -rf data")]);
	await session.done();
	assert.ok(!kept());
	assert.equal(await world.waiting(), 0);
});
