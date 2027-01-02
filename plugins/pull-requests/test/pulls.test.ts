// The owner's pull requests, from the session that opened them until they are cleaned up.
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { afterEach, beforeEach, it } from "node:test";
import { BACKGROUND_CONTEXT as context } from "@earendil-works/pi-roam/v1";
import { person } from "@earendil-works/pi-roam/v1/testing";
import {
	askedOf,
	checks,
	git,
	look,
	MERGED,
	must,
	newWorld,
	onGitHub,
	onPage,
	openSessionsIn,
	pull,
	pullWhen,
	runs,
	say,
	sessionIn,
	talkWhen,
	urlOf,
	type World,
	work,
} from "./world.ts";

const ASKED = "can't be merged yet";

let w: World;

beforeEach(async () => {
	w = await newWorld();
});

afterEach(async () => {
	await w.close();
});

const askedTimes = (said: string): number => said.split(ASKED).length - 1;

it("follows a pull request a session opened, and has that session fix what fails", async () => {
	const script = [runs("gh pr create --fill"), "Opened it.", "Fixed it."];
	const made = await work(w, "Retry payments", "retry", script);
	await writeFile(join(w.bin, "created"), `${urlOf(142)}\n`);
	await onGitHub(w, pull(142, { ...made, branch: "another-name" }, checks({ lint: "FAILURE", build: "SUCCESS" })));
	await say(w, made.session, "Open a pull request");

	const shown = await pullWhen(w, 142, ({ session }) => session !== null);
	assert.deepEqual(shown.session, { id: made.session, name: "Retry payments" });

	assert.deepEqual(
		shown.checks.failed.map(({ name, about }) => [name, about]),
		[["lint", "lint says no"]],
	);

	assert.deepEqual(shown.checks.passed, ["build"]);

	await onPage(w, async (page, ctx) => page.fix({ url: urlOf(142) }, ctx));
	const said = await talkWhen(w, made.session, (talk) => talk.includes("Fixed it."));
	assert.match(said, /lint says no/);
	assert.doesNotMatch(said, /\{\\*"name\\*":\\*"build/);
});

it("has the session go through open comments, without changing anything yet", async () => {
	const made = await work(w, "Retry payments", "retry", ["Two are right."]);
	const comment = { author: { login: "rui" }, path: "retry.ts", line: 4, bodyText: "Five tries?", url: "https://x" };
	const threads = { reviewThreads: { nodes: [{ isResolved: false, comments: { nodes: [comment] } }] } };
	await onGitHub(w, pull(142, made, threads));
	await look(w);
	await onPage(w, async (page, ctx) => page.fix({ url: urlOf(142) }, ctx));
	const said = await talkWhen(w, made.session, (talk) => talk.includes("Two are right."));
	assert.match(said, /Go through the comments on your pull request/);
	assert.match(said, /Change nothing and write nothing on GitHub before I chose/);
});

it("sends failed checks back by itself only where that is on, and twice at most", async () => {
	const made = await work(w, "Retry payments", "retry", ["One.", "Two.", "Three."]);
	const broken = (head: string) => pull(142, { ...made, head }, checks({ lint: "FAILURE" }));
	await onGitHub(w, broken("a".repeat(40)));
	assert.equal(must((await look(w))[0]).auto, false);
	await onPage(w, async (page, ctx) => page.auto({ url: urlOf(142), on: true }, ctx));
	await talkWhen(w, made.session, (talk) => talk.includes("One."));

	await onGitHub(w, broken("b".repeat(40)));
	await look(w);
	await talkWhen(w, made.session, (talk) => talk.includes("Two."));

	await onGitHub(w, broken("c".repeat(40)));
	assert.equal(must((await look(w))[0]).tries, 2);
	assert.equal(askedTimes(await talkWhen(w, made.session, () => true)), 2);

	await onGitHub(w, pull(142, { ...made, head: "d".repeat(40) }, checks({ lint: "SUCCESS" })));
	assert.equal(must((await look(w))[0]).tries, 0);
});

it("finds the session by its branch, and shows nothing merged that no session made", async () => {
	const made = await work(w, "Retry payments", "retry");
	const loose = { branch: "elsewhere", head: "a".repeat(40) };
	await onGitHub(w, pull(142, made), pull(7, loose), pull(6, loose, MERGED));
	const shown = await look(w);

	assert.deepEqual(
		shown.map(({ number, session }) => [number, session?.name]),
		[
			[142, "Retry payments"],
			[7, undefined],
		],
	);

	await assert.rejects(
		onPage(w, async (page, ctx) => page.fix({ url: urlOf(7) }, ctx)),
		/No open session/,
	);
});

it("merges the commit that was shown, as the repository prefers, and says why it couldn't", async () => {
	const made = await work(w, "Retry payments", "retry");
	await onGitHub(w, pull(142, made));
	await look(w);
	const merge = async () => onPage(w, async (page, ctx) => page.merge({ url: urlOf(142), head: made.head }, ctx));
	await writeFile(join(w.bin, "broken"), "Head branch was modified\n");
	await assert.rejects(merge(), /Head branch was modified/);

	await rm(join(w.bin, "broken"));
	await merge();
	assert.match(await askedOf(w), new RegExp(`pr merge ${urlOf(142)} --squash --match-head-commit ${made.head}`));
});

it("cleans up after what was merged, and keeps what would be lost", async () => {
	const done = await work(w, "Done", "done");
	const dirty = await work(w, "Dirty", "dirty");
	await writeFile(join(dirty.folder, "notes.txt"), "not committed");
	const ahead = await work(w, "Ahead", "ahead");
	git(ahead.folder, "commit", "--quiet", "--allow-empty", "--message=Later");
	const twice = await work(w, "Twice", "twice");
	const shared = await work(w, "Shared", "shared");
	await sessionIn(w, "Beside", shared.folder);
	const all = [done, dirty, ahead, twice, shared];
	await onGitHub(w, ...all.map((made, at) => pull(at + 1, made)));
	await look(w);
	await onGitHub(w, ...all.map((made, at) => pull(at + 1, made, MERGED)), pull(9, twice));
	await look(w);

	const found = await onPage(w, async (page, ctx) => page.leftovers({}, ctx));

	assert.deepEqual(
		found.map(({ keeps }) => keeps),
		["none", "changes", "commits", "another", "shared"],
	);

	const kept = await onPage(w, async (page, ctx) => page.clean({ urls: found.map(({ url }) => url) }, ctx));
	assert.equal(kept.length, 4);
	assert.deepEqual(await openSessionsIn(w), ["Ahead", "Beside", "Dirty", "Shared", "Twice"]);
	assert.equal(existsSync(done.folder), false);
	assert.doesNotMatch(git(w.repo, "branch"), /done/);
	assert.ok(all.slice(1).every(({ folder }) => existsSync(folder)));
});

it("is the owner's alone, and says when GitHub can't be asked", async () => {
	await writeFile(join(w.bin, "broken"), "HTTP 401: Bad credentials\n");
	await look(w);
	assert.match(await onPage(w, async ({ now }) => Promise.resolve(now.value.problem)), /Bad credentials/);
	const bob = await person(w.server, { name: "Bob" }, context);
	await assert.rejects(onPage(w, async ({ now }) => Promise.resolve(now.value), bob));
});
