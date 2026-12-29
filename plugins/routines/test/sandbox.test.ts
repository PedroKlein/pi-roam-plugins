// A routine whose folder is in a sandbox of the Sandboxes plugin, where only the session of an agent can work.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { afterEach, beforeEach, it } from "node:test";
import { fileURLToPath } from "node:url";
import { BACKGROUND_CONTEXT as context, type KindName, ThingsList, until, Workspace } from "@earendil-works/pi-roam/v1";
import type { Location } from "@earendil-works/pi-roam/v1/harness";
import type { Draft } from "../contract.ts";
import { as, draftIn, endWorld, later, must, newWorld, runEnds, save, type World } from "./world.ts";

const SANDBOXES = fileURLToPath(new URL("../../sandboxes/", import.meta.url));
const realPath = process.env["PATH"];
const realShell = process.env["SHELL"];
const realNow = Date.now;

let w: World | undefined;
let bin = "";

// No container is made: the model asks for nothing there.
beforeEach(async () => {
	bin = await mkdtemp(join(tmpdir(), "bin-"));
	await writeFile(join(bin, "docker"), "#!/bin/sh\nexit 1\n", { mode: 0o755 });
	// The plugin asks the login shell for its PATH, which could find the real one.
	process.env["SHELL"] = "/usr/bin/false";
	process.env["PATH"] = `${bin}${delimiter}${realPath ?? ""}`;
});

afterEach(async () => {
	Date.now = realNow;

	if (w !== undefined) {
		await endWorld(w);
		w = undefined;
	}

	process.env["PATH"] = realPath;

	if (realShell === undefined) {
		delete process.env["SHELL"];
	} else {
		process.env["SHELL"] = realShell;
	}

	await rm(bin, { recursive: true, force: true });
});

/** A world with a sandbox, and its place's folder there. */
async function sandboxed(): Promise<[World, Location]> {
	const world = await newWorld(["Looked at it."], undefined, [SANDBOXES]);
	w = world;

	const machine = await world.server.host.root(async (ctx) => {
		const kind = "pedroklein.sandboxes.sandbox" as KindName;
		const { list } = await ctx.get(ThingsList, { workspace: world.place, kind, from: "above" });

		return must((await until(list, ({ rows }) => rows.length > 0, ctx)).rows[0]).thing;
	}, context);

	return [world, { machine: machine as Location["machine"], folder: world.folder }];
}

it("makes no worktree for a run there, and names its session after the routine", async () => {
	const [world, at] = await sandboxed();
	execFileSync("git", ["init", "-q"], { cwd: world.folder });
	const run = await runEnds(world, await save(world, "once", draftIn(world, { at, apart: true })));
	assert.deepEqual([run.state, run.copy, run.branch], ["done", null, ""]);
	const workspace = must(run.session);
	const name = await as(world, world.owner, async (ctx) => (await ctx.get(Workspace, { workspace })).info.value.name);
	assert.match(name, /^Release check, /);
});

it("refuses there what isn't one agent's work", async () => {
	const [world, at] = await sandboxed();
	const command = "echo hi";

	const refused: readonly (readonly [Partial<Draft>, RegExp])[] = [
		[{ prompt: "", command }, /can't run in a sandbox: a command\. Choose another folder/],
		[{ prompt: "", steps: [{ kind: "command", name: "Say", command }] }, /sandbox: several steps\./],
		[{ check: { command, changed: false } }, /sandbox: a check\./],
		[{ starts: [{ kind: "lines", command, minutes: 5 }] }, /sandbox: a start from what a command prints\./],
	];

	for (const [change, why] of refused) {
		await assert.rejects(save(world, "keep", draftIn(world, { at, ...change })), why);
	}
});

it("asks GitHub from This device and starts its agent there", async () => {
	const answers = join(bin, "out");
	await writeFile(answers, "[]");
	await writeFile(join(bin, "gh"), '#!/bin/sh\ncat "$(dirname "$0")/out"\n', { mode: 0o755 });
	const [world, at] = await sandboxed();
	const starts: Draft["starts"] = [{ kind: "github", repo: "acme/shop", is: "issue" }];
	const routine = await save(world, "on", draftIn(world, { at, starts }));
	await later();
	const issue = { number: 7, title: "Broken", url: "https://github.com/acme/shop/issues/7", author: { login: "ana" } };
	await writeFile(answers, JSON.stringify([{ ...issue, createdAt: "2026-01-01T00:00:00Z" }]));
	const run = await runEnds(world, routine);
	assert.deepEqual([run.state, run.copy], ["done", null]);
	assert.match(run.why, /7/);
});
