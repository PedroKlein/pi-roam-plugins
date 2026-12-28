// Several runs of a routine at the same time, and the copy of the code each of them may have.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { afterEach, it } from "node:test";
import { setTimeout } from "node:timers/promises";
import { BACKGROUND_CONTEXT as context } from "@earendil-works/pi-roam/v1";
import { callAnswer } from "@earendil-works/pi-roam/v1/testing";
import type { Draft, Run } from "../contract.ts";
import { draftIn, endWorld, must, newWorld, runEnds, runNow, runsWhen, save, type World } from "./world.ts";

let w: World | undefined;

afterEach(async () => {
	if (w !== undefined) {
		await endWorld(w);
		w = undefined;
	}
});

const git = (folder: string, ...args: readonly string[]): string =>
	execFileSync("git", ["-c", "user.name=Ana", "-c", "user.email=ana@example.com", ...args], {
		cwd: folder,
		encoding: "utf8",
	}).trim();

/** A place whose folder is a repository with one commit, and that folder. */
async function inRepository(script?: readonly string[]): Promise<[World, string]> {
	w = await newWorld(script, undefined, [], "code");
	const code = join(w.folder, "code");
	git(code, "init", "-q", "-b", "main");
	git(code, "config", "user.name", "Ana");
	git(code, "config", "user.email", "ana@example.com");
	await writeFile(join(code, "kept.txt"), "kept\n");
	git(code, "add", ".");
	git(code, "commit", "-qm", "first");

	return [w, code];
}

const ofCommand = (world: World, command: string, change: Partial<Draft> = {}): Draft =>
	draftIn(world, { prompt: "", command, ...change });

const isRunning = ({ state }: Run): boolean => state === "running";

it("has as many runs at the same time as it may, and the rest wait", async () => {
	w = await newWorld();
	const routine = await save(w, "once", ofCommand(w, "sleep 8; echo slept", { atOnce: 2 }));
	await runNow(w, routine);
	await runNow(w, routine);
	const going = await runsWhen(w, routine, (runs) => runs.filter(isRunning).length === 2);
	assert.equal(going[0]?.state, "waiting");
	const last = await runEnds(w, routine, 3);
	assert.deepEqual([last.state, last.note], ["done", "slept"]);
	assert.deepEqual(w.server.errors, []);
});

it("goes on with all of them after a restart", async () => {
	const [world, code] = await inRepository([callAnswer("bash", { command: "touch begun; sleep 6" }), "Slept."]);
	const routine = await save(world, "once", draftIn(world, { level: "commands", atOnce: 2, apart: true }));
	await runNow(world, routine);
	const runs = await runsWhen(world, routine, (all) => all.filter(isRunning).length === 2);

	while (!runs.every(({ copy }) => existsSync(join(must(copy).tree, "begun")))) {
		await setTimeout(100);
	}

	world.server = await world.server.restart(context);
	await runEnds(world, routine, 2);
	const after = await runsWhen(world, routine, () => true);

	assert.deepEqual(
		after.map(({ session, state }) => ({ session, state })),
		runs.map(({ session }) => ({ session, state: "done" })),
	);

	assert.equal(git(code, "worktree", "list").split("\n").length, 3);
});

it("gives each run its own copy of the code, on a branch that keeps what it commits", async () => {
	const commit = "echo made > made.txt && git add made.txt && git commit -qm made";
	const [world, code] = await inRepository([callAnswer("bash", { command: commit }), "Made it."]);
	const routine = await save(world, "once", draftIn(world, { level: "commands", atOnce: 2, apart: true }));
	await runNow(world, routine);
	await runEnds(world, routine, 2);
	const runs = await runsWhen(world, routine, () => true);
	const branches = runs.map(({ branch }) => branch);
	assert.equal(new Set(branches).size, 2);

	for (const { copy, branch } of runs) {
		assert.match(branch, /^release-check-[0-9a-f]{8}$/);
		assert.equal(git(code, "show", `${branch}:made.txt`), "made");
		assert.equal(existsSync(join(must(copy).tree, "kept.txt")), true);
	}

	assert.equal(existsSync(join(code, "made.txt")), false);
	assert.equal(git(code, "status", "--porcelain"), "");
});

it("has all steps of a run work in one copy", async () => {
	const [world, code] = await inRepository([callAnswer("bash", { command: "echo made > made.txt" }), "Made it."]);

	const steps: Draft["steps"] = [
		{ kind: "agent", name: "Build", prompt: "Make it.", level: "commands" },
		{ kind: "command", name: "Keep", command: "git add made.txt && git commit -qm made && echo Kept" },
	];

	const routine = await save(world, "once", draftIn(world, { prompt: "", steps, apart: true }));
	const run = await runEnds(world, routine);
	assert.deepEqual([run.state, run.note], ["done", "Kept"]);
	assert.equal(git(code, "show", `${run.branch}:made.txt`), "made");
	assert.equal(existsSync(join(code, "made.txt")), false);
});

it("removes a command's copy when it ends, but never changes that are in no commit", async () => {
	const [world, code] = await inRepository();
	const how = 'case "$do" in commit) echo x > new && git add new && git commit -qm new;; leave) echo x > new;; esac';
	const blanks = [{ key: "do", label: "Do", value: "nothing", choices: [], ask: false }];

	const after = async (value: string): Promise<Run> => {
		const draft = ofCommand(world, how, { apart: true, blanks: blanks.map((blank) => ({ ...blank, value })) });
		const routine = await save(world, "once", draft);

		return must(
			(
				await runsWhen(world, routine, ([run]) =>
					run?.copy === null ? run.endedAt > 0 && run.told : run?.copy?.left === true,
				)
			)[0],
		);
	};

	const nothing = await after("nothing");
	assert.deepEqual([nothing.state, nothing.copy, nothing.branch], ["done", null, ""]);

	const committed = await after("commit");
	assert.equal(git(code, "show", `${committed.branch}:new`), "x");

	const left = await after("leave");
	assert.equal(existsSync(join(must(left.copy).tree, "new")), true);
	assert.equal(git(code, "worktree", "list").split("\n").length, 2);
});

it("refuses runs that would change the same files at the same time, and a copy where there is no repository", async () => {
	w = await newWorld();
	const both = draftIn(w, { level: "edit", atOnce: 2 });
	await assert.rejects(save(w, "once", both), /at the same time need/);
	const run = await runEnds(w, await save(w, "once", { ...both, apart: true }));
	assert.equal(run.state, "failed");
	assert.match(run.note, /is in no git repository/);
});
