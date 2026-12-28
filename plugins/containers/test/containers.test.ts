// Runs of a routine in containers of their own, with the Routines plugin and a real Docker.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { afterEach, it } from "node:test";
import { fileURLToPath } from "node:url";
import { BACKGROUND_CONTEXT as context, type ThingId } from "@earendil-works/pi-roam/v1";
import { makeThing, Things } from "@earendil-works/pi-roam/v1/server";
import { callAnswer } from "@earendil-works/pi-roam/v1/testing";
// eslint-disable-next-line no-restricted-imports -- a test of two plugins together, no plugin code crosses
import {
	draftIn,
	endWorld,
	must,
	newWorld,
	runEnds,
	runNow,
	runsWhen,
	save,
	talkWith,
	type World,
	withRules,
} from "../../routines/test/world.ts";
import { Containers, type Making } from "../contract.ts";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const IMAGE = "alpine/git:latest";

const docker = (...args: readonly string[]): string =>
	execFileSync("docker", args, { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();

const hasDocker = (): boolean => {
	try {
		return docker("image", "inspect", "--format", "ok", IMAGE) === "ok";
	} catch {
		return false;
	}
};

const skip = hasDocker() ? false : `needs Docker with the image ${IMAGE}`;

let w: World | undefined;

afterEach(async () => {
	if (w !== undefined) {
		await endWorld(w);
		w = undefined;
	}
});

const git = (folder: string, ...args: readonly string[]): string =>
	execFileSync("git", args, { cwd: folder, encoding: "utf8" }).trim();

/** A place whose folder is a repository with one commit, and what makes containers there. */
async function world(script?: readonly string[], making: Partial<Making> = {}): Promise<[World, string, ThingId]> {
	const made = await newWorld(script, undefined, [ROOT], "code");
	w = made;
	const code = join(made.folder, "code");
	git(code, "init", "-q", "-b", "main");
	git(code, "config", "user.name", "Ana");
	git(code, "config", "user.email", "ana@example.com");
	await writeFile(join(code, "kept.txt"), "kept\n");
	git(code, "add", ".");
	git(code, "commit", "-qm", "first");

	const { thing } = await made.server.host.root(
		async (ctx) =>
			makeThing(
				await ctx.get(Things, {}),
				Containers,
				{
					workspace: made.place,
					name: "Fresh containers",
					input: { image: IMAGE, engine: { kind: "docker" }, ...making },
					by: { kind: "person", person: made.owner.person },
				},
				ctx,
			),
		context,
	);

	return [made, code, thing];
}

const left = (run: string): string => docker("ps", "--all", "--quiet", "--filter", `name=pi-${run.slice(-12)}`);

it("runs a command in a container with the code, and brings its commits back", { skip }, async () => {
	const [made, code, room] = await world();

	const command =
		"cat kept.txt; uname -n; echo new > new.txt; git add .; git commit -qm new; echo more > more.txt; echo ok";

	const routine = await save(made, "once", draftIn(made, { prompt: "", command, room }));
	const run = await runEnds(made, routine);
	assert.deepEqual([run.state, run.note], ["done", "ok"]);
	const [closed] = await runsWhen(made, routine, ([one]) => one?.room === null);
	const { branch } = must(closed);
	assert.match(branch, /^release-check-[0-9a-f]{8}$/);
	assert.equal(git(code, "show", `${branch}:new.txt`), "new");
	assert.equal(git(code, "show", `${branch}:more.txt`), "more");
	assert.equal(git(code, "log", "-1", "--format=%an", branch), "Ana");
	assert.equal(existsSync(join(code, "new.txt")), false);
	assert.equal(git(code, "status", "--porcelain"), "");
	assert.equal(left(run.run), "");
	assert.deepEqual(made.server.errors, []);
});

it("has an agent and its tools work inside", { skip }, async () => {
	const [made, code, room] = await world([
		callAnswer("bash", { command: "cat /etc/alpine-release kept.txt; pwd" }),
		"Looked at it.",
	]);

	const routine = await save(made, "once", draftIn(made, { level: "commands", room }));
	const run = await runEnds(made, routine);
	assert.equal(run.state, "done");
	assert.match(await talkWith(made, must(run.session), "Looked at it."), /\d+\.\d+\.\d+\nkept\n\/work\/code/);
	const [closed] = await runsWhen(made, routine, ([one]) => one?.room === null);
	assert.equal(must(closed).branch, "");
	assert.equal(git(code, "branch", "--format=%(refname:short)"), "main");
	assert.equal(left(run.run), "");
});

it("removes the container of a run that is stopped", { skip }, async () => {
	const [made, , room] = await world();
	const routine = await save(made, "once", draftIn(made, { prompt: "", command: "sleep 300", room }));
	const [run] = await runsWhen(made, routine, ([one]) => one?.state === "running");
	assert.notEqual(left(must(run).run), "");
	await withRules(made, routine, async (rules, ctx) => rules.halt({ run: must(run).run }, ctx));
	const [closed] = await runsWhen(made, routine, ([one]) => one?.room === null);
	assert.equal(must(closed).state, "stopped");
	assert.equal(left(must(run).run), "");
});

it("says why there is no container", { skip }, async () => {
	const [made, , room] = await world([], { image: "localhost:1/nowhere/nothing:1" });
	const routine = await save(made, "once", draftIn(made, { prompt: "", command: "true", room }));
	const run = await runEnds(made, routine);
	assert.equal(run.state, "failed");
	assert.match(run.note, /^Couldn't start: .*(nowhere|refused|not found)/u);
	await runNow(made, routine);
	assert.equal((await runEnds(made, routine, 2)).state, "failed");
});
