// What other plugins put in a sandbox: variables, and files that they keep up to date.
import assert from "node:assert/strict";
import { afterEach, it } from "node:test";
import type { ContainerPart, SessionContainer } from "../contract.server.ts";
import {
	containersOf,
	docker,
	endWorld,
	later,
	newWorld,
	restart,
	runs,
	say,
	skip,
	startAt,
	talkWith,
	updateNow,
	type World,
	withBox,
} from "./world.ts";

let w: World | undefined;

afterEach(async () => {
	globalThis.containerParts = undefined;

	if (w !== undefined) {
		await endWorld(w);
		w = undefined;
	}
});

async function worldWith(parts: readonly ContainerPart[], ...rest: Parameters<typeof newWorld>): Promise<World> {
	globalThis.containerParts = parts;
	w = await newWorld(...rest);

	return w;
}

const part = (
	name: string,
	update: (container: SessionContainer) => Promise<unknown>,
	variables: Readonly<Record<string, string>> = {},
): ContainerPart => ({
	name,
	variables,
	update: async (container) => {
		await update(container);
	},
});

const partsOf = async (at: World, session: Parameters<typeof withBox>[1]) =>
	withBox(at, session, async (box) => Promise.resolve(box.parts.value));

const inside = (session: string, command: string): string =>
	docker("exec", containersOf(session as Parameters<typeof containersOf>[0]), "sh", "-c", command);

it("has them before its start script and the agent, and keeps them up to date", { skip }, async () => {
	const calls: boolean[] = [];

	const tokens = part(
		"Tokens",
		async ({ isNew, shell }) => {
			calls.push(isNew);
			await shell('cat > "$1"; pwd > /opt/where', ["/opt/a token"], { input: `token ${String(calls.length)}` });
		},
		{ TOKEN_FILE: "/opt/a token" },
	);

	const at = await worldWith([tokens], [runs('cat started; cat "$TOKEN_FILE" /opt/where'), "Done."], {
		start: 'cp "$TOKEN_FILE" started; echo >> started',
	});

	const session = await startAt(at, at.code);
	await say(at, session, "Hi");
	assert.match(await talkWith(at, session, "Done."), /token 1\ntoken 1\/work\/webshop/u);
	assert.deepEqual(await partsOf(at, session), [{ name: "Tokens", workedAt: 0, problem: "" }]);
	await later(at, 0);
	assert.equal(inside(session, 'cat "$TOKEN_FILE"'), "token 2");
	await updateNow(at, session);
	assert.equal(inside(session, 'cat "$TOKEN_FILE"'), "token 3");
	await restart(at);
	await later(at, 0);
	assert.deepEqual(calls.slice(0, 3), [true, false, false]);
	assert.equal(calls.slice(3).includes(true), false);
	assert.ok(calls.length > 3);
	assert.deepEqual(at.server.errors, []);
});

it("can get a repository into an empty sandbox, which has no folder to bring work back to", { skip }, async () => {
	const clones = part("Clones", async ({ isNew, shell }) =>
		isNew ? shell("git init -q -b trunk . && echo hello > read.me", [], { seconds: 1800 }) : undefined,
	);

	const at = await worldWith([clones], [runs("git status; pwd"), "Done."]);
	const session = await startAt(at, undefined);
	await say(at, session, "Hi");
	assert.match(await talkWith(at, session, "Done."), /On branch trunk.*read\.me.*\/work/su);

	await assert.rejects(
		withBox(at, session, async (box, ctx) => box.bringBack({}, ctx)),
		/no folder/u,
	);
});

it("doesn't start without them, says whose fault it is, and tries again", { skip }, async () => {
	let isDown = true;

	const keys = part("Keys", async ({ shell }) => {
		assert.equal(await shell("echo ' one '"), "one");
		await shell(isDown ? "echo no key today >&2; exit 4" : "touch /opt/key");
	});

	const at = await worldWith([keys], [runs("ls /opt/key"), "It failed.", runs("ls /opt/key"), "It worked."]);
	const session = await startAt(at, at.code);
	await say(at, session, "Hi");
	const why = /Keys couldn't get the sandbox ready: no key today/u;
	assert.match(await talkWith(at, session, "It failed."), why);

	await withBox(at, session, async (box) => {
		assert.equal(box.now.value.state, "failed");
		assert.match(box.now.value.problem, why);
		await Promise.resolve();
	});

	assert.equal(containersOf(session), "");
	isDown = false;
	await say(at, session, "Again");
	assert.match(await talkWith(at, session, "It worked."), /tool-result: \/opt\/key/u);
	assert.deepEqual(at.server.errors, []);
});

it("goes on when one fails later, and says so until it works again", { skip }, async (t) => {
	const log = t.mock.method(console, "error");
	let isDown = false;

	const keys = part("Keys", async ({ shell }) => shell(isDown ? "echo no key today >&2; exit 4" : "true"));
	const others = part("Others", async ({ shell }) => shell("date +%s%N > /opt/others"));
	const at = await worldWith([keys, others], [runs("true"), "Done.", runs("cat /opt/others"), "Still here."]);
	const session = await startAt(at, at.code);
	await say(at, session, "Hi");
	await talkWith(at, session, "Done.");
	const before = inside(session, "cat /opt/others");
	const began = Date.now();
	isDown = true;
	await later(at, 0);
	await later(at, 0);
	assert.notEqual(inside(session, "cat /opt/others"), before);
	const [failing, fine] = await partsOf(at, session);
	assert.equal(failing?.problem, "no key today");
	assert.ok(failing.workedAt > 0 && failing.workedAt <= began);
	assert.deepEqual(fine, { name: "Others", workedAt: 0, problem: "" });
	assert.equal(log.mock.calls.filter((one) => String(one.arguments[0]).includes("Keys failed in")).length, 1);
	await say(at, session, "Go on");
	await talkWith(at, session, "Still here.");
	isDown = false;
	await updateNow(at, session);
	assert.deepEqual((await partsOf(at, session))[0], { name: "Keys", workedAt: 0, problem: "" });
	await later(at, 24 * 60);
	assert.deepEqual(await partsOf(at, session), []);
});

it("refuses two that set the same variable differently", { skip }, async () => {
	const at = await worldWith(
		[
			part("One", async () => Promise.resolve(), { PORT: "1", SAME: "x" }),
			part("Two", async () => Promise.resolve(), { PORT: "2", SAME: "x" }),
		],
		[runs("true"), "It failed."],
	);

	const session = await startAt(at, at.code);
	await say(at, session, "Hi");
	assert.match(await talkWith(at, session, "It failed."), /One and Two both set the variable PORT/u);
});
