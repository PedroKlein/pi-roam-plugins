// What a session gets when its sandbox can't start: words that say why, and never this device instead.
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { mkdir, rm } from "node:fs/promises";
import { join } from "node:path";
import { afterEach, it } from "node:test";
import {
	disableDevice,
	docker,
	endWorld,
	git,
	IMAGE,
	newWorld,
	runs,
	say,
	skip,
	startAt,
	talkWith,
	type World,
	withBox,
	withEditor,
} from "./world.ts";

let w: World | undefined;

afterEach(async () => {
	if (w !== undefined) {
		await endWorld(w);
		w = undefined;
	}
});

for (const [name, change, why] of [
	["an image that isn't there", { image: "localhost:1/nothing:1" }, /localhost:1\/nothing:1/u],
	["a start script that fails", { start: "echo no database >&2\nexit 3" }, /The start script failed: no database/u],
	["a setup that fails", { setup: "echo no such tool >&2\nexit 3" }, /The setup failed: no such tool/u],
] as const) {
	it(`says why with ${name}`, { skip }, async () => {
		w = await newWorld([runs("touch on-the-device.txt"), "It failed."], change);
		const session = await startAt(w, w.code);
		await say(w, session, "Hi");
		assert.match(await talkWith(w, session, "It failed."), why);

		await withBox(w, session, async (box) => {
			assert.equal(box.now.value.state, "failed");
			assert.match(box.now.value.problem, why);
			await Promise.resolve();
		});

		assert.equal(existsSync(join(w.code, "on-the-device.txt")), false);
		assert.deepEqual(w.server.errors, []);
	});
}

it("starts afresh over what a start that was cut off left running", { skip }, async () => {
	w = await newWorld([runs("true"), "It failed.", runs("cat /opt/up"), "It worked."], {
		start: "test -e /root/mended; echo up > /opt/up",
	});

	const session = await startAt(w, w.code);
	await say(w, session, "Hi");
	await talkWith(w, session, "It failed.");
	const [home = ""] = docker("volume", "ls", "--quiet", "--filter", `name=${session}-home`).split("\n");
	const name = home.replace(/-home$/u, "");
	docker("run", "--detach", "--name", name, "--volume", `${home}:/root`, "--entrypoint", "sleep", IMAGE, "infinity");
	docker("exec", name, "touch", "/root/mended");
	await say(w, session, "Again");
	assert.match(await talkWith(w, session, "It worked."), /tool-result: up/u);
});

for (const anyone of [false, true]) {
	it(`${anyone ? "lets" : "doesn't let"} people without This device bring work back`, { skip }, async () => {
		w = await newWorld([runs("echo x > x.txt"), "Done."], { anyone });
		await disableDevice(w);
		const session = await startAt(w, w.code);
		await say(w, session, "Hi");
		await talkWith(w, session, "Done.");
		const back = withBox(w, session, async (box, ctx) => box.bringBack({}, ctx));

		if (anyone) {
			assert.equal(git(w.code, "show", `${(await back).branch}:x.txt`), "x");
		} else {
			await assert.rejects(back, /This device|machine/iu);
			assert.equal(git(w.code, "branch", "--list", "sandbox/*"), "");
		}
	});
}

it("copies a folder only for people who may use This device, unless its settings say so", { skip }, async () => {
	w = await newWorld([runs("cat src/basket.ts"), "Done."]);
	const ben = await withEditor(w);
	const before = await startAt(ben, w.code, "Before");
	await say(ben, before, "Hi");
	assert.match(await talkWith(ben, before, "Done."), /total = 1/u);
	await disableDevice(w);
	const after = await startAt(ben, w.code, "After");
	await say(ben, after, "Hi");
	const talk = await talkWith(ben, after, "Done.");
	assert.match(talk, /people without access to This device/u);
	assert.doesNotMatch(talk, /total = 1/u);
	const own = await startAt(w, w.code, "Own");
	await say(w, own, "Hi");
	assert.match(await talkWith(w, own, "Done."), /total = 1/u);
});

it("copies a folder for everyone when its settings say so", { skip }, async () => {
	w = await newWorld([runs("cat src/basket.ts"), "Done."], { anyone: true });
	const ben = await withEditor(w);
	await disableDevice(w);
	const session = await startAt(ben, w.code);
	await say(ben, session, "Hi");
	assert.match(await talkWith(ben, session, "Done."), /total = 1/u);
});

it("copies no folder when its settings say so", { skip }, async () => {
	w = await newWorld([], { copies: false });
	await assert.rejects(startAt(w, w.code), /start without a folder/u);
});

it("needs a Git repository with a commit, and starts once it is one", { skip }, async () => {
	w = await newWorld([
		runs("true"),
		"No repository.",
		runs("true"),
		"No commit.",
		runs("git status"),
		"Now it works.",
	]);

	const folder = join(w.code, "../new");
	await mkdir(folder);
	const session = await startAt(w, folder);
	await say(w, session, "One");
	assert.match(await talkWith(w, session, "No repository."), /isn't in a Git repository/u);
	git(folder, "init", "-q", "-b", "main");
	await say(w, session, "Two");
	assert.match(await talkWith(w, session, "No commit."), /has no commit yet/u);

	git(
		folder,
		"-c",
		"user.name=Ana",
		"-c",
		"user.email=ana@example.com",
		"commit",
		"-q",
		"--allow-empty",
		"-m",
		"First",
	);

	await say(w, session, "Three");
	assert.match(await talkWith(w, session, "Now it works."), /On branch main/u);
	await rm(folder, { recursive: true });
	assert.deepEqual(w.server.errors, []);
});
