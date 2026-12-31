import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { after, before, it } from "node:test";
import { fileURLToPath } from "node:url";
import { type KindName, PI_WORKSPACE, Workspace, withTicks } from "@earendil-works/pi-roam/v1";
import { as, folderOfSession, must, newWorld, send, type World } from "./world.ts";

const PLACES = fileURLToPath(new URL("../../places/", import.meta.url));
const REPO = "github.com/ada/little-lamp";
const LOGIN_SHELL = process.env["SHELL"];

let w: World;

before(async () => {
	w = await newWorld({ more: [PLACES] });
	const repo = join(w.folder, "little-lamp");
	await mkdir(repo);
	const listed = JSON.stringify([{ path: REPO, fullPath: repo }]);
	await writeFile(join(w.folder, "shell"), `#!/bin/sh\necho '${listed}'\n`, { mode: 0o755 });
	process.env["SHELL"] = join(w.folder, "shell");
});

after(async () => {
	process.env["SHELL"] = LOGIN_SHELL;
	await w.close();
});

it("starts in the folder of the repo that a workstream of Places has, and tells the model what the place is for", async () => {
	const lamp = await as(w, w.owner, async (ctx) => {
		const make = must(withTicks(await ctx.get(Workspace, { workspace: PI_WORKSPACE }), "make"));
		const input = { repos: [REPO], instructions: "Firmware for the lamp on the desk." };

		return (await make.makeWorkspace({ kind: "pedroklein.places.workstream" as KindName, name: "Lamp", input }, ctx))
			.workspace;
	});

	const sent = await send(w, "Make little-lamp blink");
	assert.deepEqual(sent.to?.to, { kind: "place", workspace: lamp, repo: REPO });
	assert.equal(await folderOfSession(w, must(sent.session)), join(w.folder, "little-lamp"));

	let told = "";

	w.finds = (asked) => {
		told = asked;

		return { place: 0 };
	};

	await send(w, "Something else");
	assert.match(told, /Lamp\\n {3}Repos: github.com\/ada\/little-lamp\\n {3}About: Firmware for the lamp/);
});
