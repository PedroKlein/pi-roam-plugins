// A routine that works in a folder of its own, not in that of its place.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { afterEach, it } from "node:test";
import { BACKGROUND_CONTEXT as context } from "@earendil-works/pi-roam/v1";
import { ThisDevice } from "@earendil-works/pi-roam/v1/environments";
import type { Location } from "@earendil-works/pi-roam/v1/harness";
import { OneThing } from "@earendil-works/pi-roam/v1/server";
import { callAnswer, ids } from "@earendil-works/pi-roam/v1/testing";
import { draftIn, endWorld, must, newWorld, runEnds, save, talkWith, type World } from "./world.ts";

let w: World | undefined;

afterEach(async () => {
	if (w !== undefined) {
		await endWorld(w);
		w = undefined;
	}
});

/** A second folder on this device, with one file. */
async function elsewhere(script?: readonly string[]): Promise<[World, Location]> {
	const world = await newWorld(script, undefined, [], "code");
	w = world;
	const folder = ids.folder(join(world.folder, "papers"));
	await mkdir(folder);
	await writeFile(join(folder, "one.txt"), "first\n");

	const device = await world.server.host.root(
		async (ctx) => (await ctx.get(OneThing, { kind: ThisDevice.name })).thing.value,
		context,
	);

	return [world, { machine: device as Location["machine"], folder }];
}

it("runs its command and its check there", async () => {
	const [world, at] = await elsewhere();
	const check = { command: "cat one.txt", changed: false };
	const command = 'echo "$ROUTINE_TEXT in $(basename "$PWD")"';
	const routine = await save(world, "once", draftIn(world, { prompt: "", command, check, at }));
	assert.equal((await runEnds(world, routine)).note, "first in papers");
});

it("has its agent work there", async () => {
	const [world, at] = await elsewhere([callAnswer("bash", { command: "cat one.txt" }), "Read it."]);
	const routine = await save(world, "once", draftIn(world, { level: "commands", at }));
	const { session } = await runEnds(world, routine);
	assert.match(await talkWith(world, must(session), "Read it."), /first/);
});

it("makes each run's own copy of the repository there", async () => {
	const [world, at] = await elsewhere();
	const git = (...args: readonly string[]) => execFileSync("git", args, { cwd: at.folder });
	git("init", "-q");
	git("add", ".");
	git("-c", "user.name=Ana", "-c", "user.email=ana@example.com", "commit", "-qm", "first");
	const command = 'echo "$(basename "$PWD") has $(cat one.txt)"';
	const routine = await save(world, "once", draftIn(world, { prompt: "", command, apart: true, at }));
	assert.match((await runEnds(world, routine)).note, /^papers-release-check-[0-9a-f]{8} has first$/);
});
