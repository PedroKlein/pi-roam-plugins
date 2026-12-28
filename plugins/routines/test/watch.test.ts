// What a routine looks at outside of Roam: which new things start a run, and what the run is told.
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { after, afterEach, before, beforeEach, it } from "node:test";
import type { WorkspaceId } from "@earendil-works/pi-roam/v1";
import type { Draft, Watched } from "../contract.ts";
import {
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
const realPath = process.env["PATH"];
let bin = "";
let w: World | undefined;

before(async () => {
	bin = await mkdtemp(join(tmpdir(), "gh-"));

	const script =
		'#!/bin/sh\ncd "$(dirname "$0")"\necho "$@" > asked\n[ -f broken ] && { cat broken >&2; exit 1; }\ncat out\n';

	await writeFile(join(bin, "gh"), script, { mode: 0o755 });
	process.env["PATH"] = `${bin}${delimiter}${realPath ?? ""}`;
});

after(async () => {
	process.env["PATH"] = realPath;
	await rm(bin, { recursive: true, force: true });
});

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

const pull = (number: number, change: object = {}): object => ({
	number,
	title: `Change ${String(number)}`,
	url: `https://github.com/acme/shop/pull/${String(number)}`,
	author: { login: "ana" },
	headRefName: `change-${String(number)}`,
	baseRefName: "main",
	headRefOid: "aaa",
	createdAt: "2026-01-01T00:00:00Z",
	...change,
});

const onGitHub = async (...all: readonly object[]): Promise<void> => writeFile(join(bin, "out"), JSON.stringify(all));

/** A routine that is on and has looked once. */
async function watching(watched: Watched, change: Partial<Draft> = {}): Promise<[World, WorkspaceId]> {
	w = await newWorld(["Looked at it."]);
	const routine = await save(w, "on", draftIn(w, { starts: [watched], atOnce: 5, ...change }));

	return [w, routine];
}

/** Some minutes go by, and it looks again. */
async function later(minutes = 6): Promise<void> {
	// Its first look comes within a second or two.
	await new Promise((done) => {
		setTimeout(done, 4000);
	});

	const from = Date.now;
	Date.now = () => from() + minutes * 60_000;
}

it("starts a run for each new line of a command, and for none that was there", async () => {
	const watched = { kind: "lines", command: "cat list.txt", minutes: 5 } as const;
	w = await newWorld(["Looked at it."]);
	const list = join(w.folder, "list.txt");
	await writeFile(list, "one\ntwo\n");
	const routine = await save(w, "on", draftIn(w, { starts: [watched], atOnce: 5 }));
	await later();
	await writeFile(list, "one\ntwo\nthree\nfour $(touch bad)\n");
	const run = await runEnds(w, routine, 2);
	const runs = await runsWhen(w, routine, () => true);
	assert.deepEqual(runs.map(({ why }) => why).sort(), ["four $(touch bad)", "three"]);
	assert.match(await talkWith(w, must(run.session), "Looked"), /three|four/);
	await later();
	await later();
	assert.equal((await runsWhen(w, routine, () => true)).length, 2);
	assert.deepEqual(w.server.errors, []);
});

it("starts for a new pull request, and again for new commits when it says so", async () => {
	await onGitHub(pull(1));
	const [world, routine] = await watching({ kind: "github", repo: "acme/shop", is: "changed", label: "agent" });
	await later();
	await onGitHub(pull(2), pull(1));
	const first = await runEnds(world, routine);
	assert.equal(first.why, "Pull request #2: Change 2");
	assert.match(await talkWith(world, must(first.session), "Looked"), /by ana, from change-2 into main: https:/);
	assert.match(await readFile(join(bin, "asked"), "utf8"), /^pr list --state open --repo acme\/shop --label agent /);
	await later();
	await onGitHub(pull(2), pull(1, { headRefOid: "bbb" }));
	assert.equal((await runEnds(world, routine, 2)).why, "Pull request #1: Change 1");
});

it("starts nothing for what came while it was off", async () => {
	const { headRefName: _head, baseRefName: _base, headRefOid: _oid, ...issue } = pull(5) as Record<string, unknown>;
	await onGitHub();
	const [world, routine] = await watching({ kind: "github", repo: "", is: "issue" });
	await later();
	await withRules(world, routine, async (rules, ctx) => rules.turn({ on: false }, ctx));
	await later();
	await onGitHub(issue);
	await withRules(world, routine, async (rules, ctx) => rules.turn({ on: true }, ctx));
	await later();
	await later();
	await onGitHub({ ...issue, number: 6 }, issue);
	const run = await runEnds(world, routine);
	assert.equal(run.why, "Issue #6: Change 5");
	assert.equal((await runsWhen(world, routine, () => true)).length, 1);
});

it("says that there is no gh to look with", async () => {
	const usual = process.env["PATH"];
	process.env["PATH"] = "/usr/bin:/bin";

	try {
		const [world, routine] = await watching({ kind: "github", repo: "acme/shop", is: "opened" });
		await statusWhen(world, routine, ({ starts: [start] }) => (start?.label ?? "").includes("no gh in the PATH"));
	} finally {
		process.env["PATH"] = usual;
	}
});

it("says why it can't look, and goes on once it can", async () => {
	await onGitHub(pull(1));
	await writeFile(join(bin, "broken"), "To get started with GitHub CLI, please run: gh auth login\n");
	const [world, routine] = await watching({ kind: "github", repo: "acme/shop", is: "opened" });
	const label = ({ starts: [start] }: Awaited<ReturnType<typeof statusWhen>>): string => start?.label ?? "";
	await statusWhen(world, routine, (status) => /Can't look now: .*gh auth login/.test(label(status)));
	await rm(join(bin, "broken"));
	await later();
	await statusWhen(world, routine, (status) => label(status) === "For each new pull request in acme/shop");
	await later();
	await onGitHub(pull(2), pull(1));
	assert.equal((await runEnds(world, routine)).why, "Pull request #2: Change 2");
});
