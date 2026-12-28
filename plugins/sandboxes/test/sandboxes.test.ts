import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { afterEach, it } from "node:test";
import {
	agentMay,
	containersOf,
	docker,
	endWorld,
	git,
	later,
	newWorld,
	removeSession,
	restart,
	runs,
	say,
	skip,
	startAt,
	startByDefault,
	talkWith,
	unnamedVolumes,
	until,
	volumesOf,
	type World,
	withBox,
} from "./world.ts";

let w: World | undefined;

afterEach(async () => {
	if (w !== undefined) {
		await endWorld(w);
		w = undefined;
	}
});

async function world(...args: Parameters<typeof newWorld>): Promise<World> {
	w = await newWorld(...args);

	return w;
}

it("works on a copy in a container, and brings the work back as a branch", { skip }, async () => {
	const at = await world(
		[
			runs("cat /etc/alpine-release; pwd; git status --short; cat .env.test; git log -1 --format=%an"),
			runs(
				"echo 'export const total = 2;' > src/basket.ts && git commit -qm 'Round once' src/basket.ts && echo x > left.txt",
			),
			"Fixed.",
		],
		{ also: [".env.test", "../secret", "missing"] },
	);

	const before = git(at.code, "status", "--short");
	const session = await startAt(at, at.code);
	await say(at, session, "Fix it");
	const talk = await talkWith(at, session, "Fixed.");
	assert.match(talk, /\d+\.\d+\.\d+\n\/work\/webshop\n\?\? notes\.txt\nKEY=test\nAna/u);
	const seen = await withBox(at, session, async (box, ctx) => box.look({}, ctx));

	assert.deepEqual(seen, {
		commits: 1,
		files: [
			{ how: "added", path: "left.txt", added: 1, removed: 0 },
			{ how: "changed", path: "src/basket.ts", added: 1, removed: 1 },
		],
		more: 0,
	});

	const { branch } = await withBox(at, session, async (box, ctx) => box.bringBack({}, ctx));
	assert.equal(branch, "sandbox/round-the-basket-total");
	assert.equal(git(at.code, "show", `${branch}:src/basket.ts`), "export const total = 2;");
	assert.equal(git(at.code, "show", `${branch}:left.txt`), "x");
	assert.equal(git(at.code, "log", "-1", "--format=%an %s", `${branch}~1`), "Ana Round once");
	assert.equal(git(at.code, "status", "--short"), before);
	assert.equal(git(at.code, "branch", "--show-current"), "main");
	assert.equal(existsSync(join(at.code, "left.txt")), false);

	assert.deepEqual(await withBox(at, session, async (box, ctx) => box.look({}, ctx)), {
		commits: 0,
		files: [],
		more: 0,
	});

	assert.deepEqual(at.server.errors, []);
});

it("stops when nobody used it for its time, and goes on with its files", { skip }, async () => {
	const at = await world(
		[
			runs("echo one > one.txt; echo hi > ~/kept"),
			"First.",
			runs("cat one.txt ~/kept; echo two > two.txt"),
			"Second.",
		],
		{ stopMinutes: 5 },
	);

	const session = await startAt(at, join(at.code, "src"));
	await say(at, session, "Start");
	await talkWith(at, session, "First.");
	await later(at, 0);
	await later(at, 4);
	assert.notEqual(containersOf(session), "");
	await later(at, 6);
	assert.equal(containersOf(session), "");

	await withBox(at, session, async (box, ctx) => {
		assert.equal(box.now.value.state, "stopped");
		assert.equal((await box.look({}, ctx)).files[0]?.path, "src/one.txt");
	});

	assert.equal(git(at.code, "show", `refs/sandbox/kept/${session}:src/one.txt`), "one");
	await say(at, session, "Go on");
	assert.match(await talkWith(at, session, "Second."), /one\nhi/u);
	assert.notEqual(containersOf(session), "");
	assert.deepEqual(at.server.errors, []);
});

it("runs its start script each time it starts, and leaves on what that started", { skip }, async () => {
	const look = runs("cat ups; pgrep -f 'sleep 98765'");

	const at = await world([look, "First.", look, "Second."], {
		start: "basename $PWD >> ups\ncat src/basket.ts\nsleep 98765 &",
		stopMinutes: 5,
	});

	const session = await startAt(at, at.code);
	await say(at, session, "One");
	assert.match(await talkWith(at, session, "First."), /: webshop\n\d+\n/u);
	await later(at, 6);
	assert.equal(containersOf(session), "");
	await say(at, session, "Two");
	assert.match(await talkWith(at, session, "Second."), /: webshop\nwebshop\n\d+\n/u);
	assert.deepEqual(at.server.errors, []);
});

it("brings the work back by itself when it stops, if its settings say so", { skip }, async () => {
	const at = await world([runs("echo one > one.txt"), "Done.", runs("true"), "Same."], {
		stopMinutes: 1,
		returns: true,
	});

	const session = await startAt(at, at.code);
	const branches = () => git(at.code, "branch", "--list", "sandbox/*", "--format=%(refname:short)");
	await say(at, session, "Hi");
	await talkWith(at, session, "Done.");
	await later(at, 0);
	await later(at, 2);
	assert.equal(containersOf(session), "");
	assert.equal(branches(), "sandbox/round-the-basket-total");
	assert.equal(git(at.code, "show", `${branches()}:one.txt`), "one");
	await say(at, session, "Again");
	await talkWith(at, session, "Same.");
	await later(at, 0);
	await later(at, 2);
	assert.equal(branches(), "sandbox/round-the-basket-total");
	assert.deepEqual(at.server.errors, []);
});

it("adds to the branch it brought back before, unless that went another way", { skip }, async () => {
	const at = await world([
		...[runs("echo one > one.txt"), "First."],
		...[runs("echo two > two.txt; git add .; git commit -qm Two"), "Second."],
		...[runs("echo three > three.txt"), "Third."],
	]);

	const session = await startAt(at, at.code);
	const back = async () => (await withBox(at, session, async (box, ctx) => box.bringBack({}, ctx))).branch;
	await say(at, session, "One");
	await talkWith(at, session, "First.");
	const first = await back();
	await say(at, session, "Two");
	await talkWith(at, session, "Second.");

	assert.equal(
		(await withBox(at, session, async (box, ctx) => box.look({}, ctx))).files.map(({ path }) => path).join(),
		"two.txt",
	);

	const second = await back();
	assert.equal(git(at.code, "show", `${second}:two.txt`), "two");
	git(at.code, "update-ref", `refs/heads/${second}`, "main");
	git(at.code, "stash", "--include-untracked", "--quiet");
	git(at.code, "checkout", "-q", second);
	git(at.code, "commit", "-q", "--allow-empty", "-m", "Mine");
	const mine = git(at.code, "rev-parse", "HEAD");
	await say(at, session, "Three");
	await talkWith(at, session, "Third.");
	const third = await back();
	assert.notEqual(third, second);
	assert.equal(git(at.code, "rev-parse", second), mine);
	assert.equal(git(at.code, "show", `${third}:three.txt`), "three");
	assert.ok([first, second, third].every((branch) => branch.startsWith("sandbox/")));
});

it("leaves what you hadn't committed yourself out of the branch, so that you can switch to it", { skip }, async () => {
	const at = await world([
		...[runs("git status --short; rm notes.txt"), "None."],
		...[runs("echo one > 'one ü.txt'"), "First."],
		...[runs("echo two > two.txt; rm src/basket.ts"), "Second."],
	]);

	await writeFile(join(at.code, ".gitignore"), ".env.test\nmine\n");
	const mine = git(at.code, "status", "--short");
	const session = await startAt(at, at.code);
	const back = async () => (await withBox(at, session, async (box, ctx) => box.bringBack({}, ctx))).branch;
	const made = (branch: string) => git(at.code, "diff", "--name-status", "-z", "main", branch).split("\0").join(" ");
	await say(at, session, "None");
	assert.match(await talkWith(at, session, "None."), / M \.gitignore\n\?\? notes\.txt/u);
	const branch = await back();
	assert.equal(made(branch), "");
	await say(at, session, "One");
	await talkWith(at, session, "First.");
	assert.equal(await back(), branch);
	assert.equal(made(branch), "A one ü.txt ");
	await say(at, session, "Two");
	await talkWith(at, session, "Second.");
	assert.equal(await back(), branch);
	assert.equal(made(branch), "A one ü.txt D src/basket.ts A two.txt ");
	git(at.code, "switch", "-q", branch);
	assert.equal(git(at.code, "status", "--short"), mine);
});

it("tells the session's agents where they are, and keeps This device from them", { skip }, async () => {
	const at = await world(["Hello."]);
	const session = await startAt(at, at.code);
	await say(at, session, "Hi");
	await talkWith(at, session, "Hello.");
	assert.match(await talkWith(at, session, "Hello."), /You work in a container made for this session/u);
	assert.equal(await agentMay(at, session, "device"), false);
	assert.equal(await agentMay(at, session, "box"), true);
});

it("goes on after Pi restarts, with its container and after that stopped", { skip }, async () => {
	const at = await world([
		...[runs("echo one > one.txt"), "First."],
		...[runs("cat one.txt; echo two > two.txt"), "Second."],
		...[runs("cat one.txt two.txt"), "Third."],
	]);

	const session = await startAt(at, at.code);
	await say(at, session, "One");
	await talkWith(at, session, "First.");
	const container = containersOf(session);
	await restart(at);
	await say(at, session, "Two");
	assert.match(await talkWith(at, session, "Second."), /tool-result: one/u);
	assert.equal(containersOf(session), container);
	docker("rm", "--force", container);
	await restart(at);
	await say(at, session, "Three");
	assert.match(await talkWith(at, session, "Third."), /tool-result: one\ntwo/u);
	assert.deepEqual(at.server.errors, []);
});

it("is where every session of a place works that has it in its Session defaults", { skip }, async () => {
	const at = await world([runs("pwd; hostname"), "Here."]);
	const session = await startByDefault(at);
	await say(at, session, "Hi");
	assert.match(await talkWith(at, session, "Here."), /\/work\/webshop\nsandbox/u);
	assert.deepEqual(at.server.errors, []);
});

it("starts empty in a new folder", { skip }, async () => {
	const at = await world([runs("pwd; ls -A | wc -l"), "Empty."]);
	const session = await startAt(at, undefined);
	await say(at, session, "Hi");
	assert.match(await talkWith(at, session, "Empty."), /\/work\n0/u);

	await assert.rejects(
		withBox(at, session, async (box, ctx) => box.bringBack({}, ctx)),
		/no folder/u,
	);
});

it("names the copy after the repository, not after a worktree's branch", { skip }, async () => {
	const at = await world([runs("pwd; echo x > x.txt"), "Done."]);
	const bare = join(at.code, "../orders-api/.bare");
	git(at.code, "clone", "-q", "--bare", at.code, bare);
	const main = join(bare, "../main");
	git(bare, "worktree", "add", "-q", main, "main");
	const session = await startAt(at, join(main, "src"));
	await say(at, session, "Hi");
	assert.match(await talkWith(at, session, "Done."), /\/work\/orders-api\/src\n/u);
	const { branch } = await withBox(at, session, async (box, ctx) => box.bringBack({}, ctx));
	assert.equal(git(main, "show", `${branch}:src/x.txt`), "x");
});

it("copies a shallow clone", { skip }, async () => {
	const at = await world([runs("git log --oneline | wc -l; echo x > x.txt"), "Done."]);
	git(at.code, "add", ".");
	git(at.code, "commit", "-qm", "Second");
	const shallow = join(at.code, "../shallow");
	git(at.code, "clone", "-q", "--depth", "1", `file://${at.code}`, shallow);
	const session = await startAt(at, shallow);
	await say(at, session, "Hi");
	assert.match(await talkWith(at, session, "Done."), /: 1\n/u);
	const { branch } = await withBox(at, session, async (box, ctx) => box.bringBack({}, ctx));
	assert.equal(git(shallow, "show", `${branch}:x.txt`), "x");
});

it("deletes the files a week after its session", { skip }, async () => {
	const unnamed = unnamedVolumes();
	const at = await world([runs("echo one > one.txt"), "Done."]);
	const session = await startAt(at, at.code);
	await say(at, session, "Hi");
	await talkWith(at, session, "Done.");
	await removeSession(at, session);
	await until(() => containersOf(session) === "");
	assert.equal(volumesOf(session), 2);
	assert.equal(git(at.code, "show", `refs/sandbox/kept/${session}:one.txt`), "one");
	await later(at, 8 * 24 * 60);
	assert.equal(volumesOf(session), 0);
	assert.equal(unnamedVolumes(), unnamed);
	assert.deepEqual(at.server.errors, []);
});
