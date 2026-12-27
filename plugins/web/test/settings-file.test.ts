// The settings of a Web and the file they can be kept in: always the same, whoever changes them.
import assert from "node:assert/strict";
import { lstat, mkdtemp, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, it } from "node:test";
import type { Settings } from "../contract.ts";
import { eventually, type World, world } from "./world.ts";

let w: World;
let folder: string;
let file: string;

const uses = async (): Promise<readonly string[]> =>
	w.web(async (web) => Promise.resolve(web.settings.value.providers.map(({ use }) => use)));

const inFile = async () => JSON.parse(await readFile(file, "utf8")) as Settings;

const keep = async (path = file) => w.web(async (web, ctx) => web.keepIn({ path }, ctx));

beforeEach(async () => {
	w = await world();
	folder = await mkdtemp(join(tmpdir(), "web-settings-"));
	file = join(folder, "web.json");
});

afterEach(async () => {
	await w.close();
	await rm(folder, { recursive: true, force: true });
});

it("starts with Brave and Exa, writes the file once asked to, and never a key into it", async () => {
	assert.deepEqual(await uses(), ["brave", "exa"]);
	await w.web(async (web, ctx) => web.setKey({ provider: "brave", key: "secret-key" }, ctx));
	await keep();

	const text = await readFile(file, "utf8");
	assert.doesNotMatch(text, /secret/);

	assert.deepEqual(JSON.parse(text), {
		providers: [
			{ use: "brave", country: "ALL", language: "en", safeSearch: "moderate", extraSnippets: true },
			{ use: "exa", type: "auto", results: 10, freshPages: "when-needed" },
		],
		reading: { offerBrowser: true, privateAddresses: false },
	});

	await w.web(async (web, ctx) => {
		await web.moveProvider({ provider: "exa", to: 0 }, ctx);
		await web.addProvider({ provider: "searxng" }, ctx);
	});

	assert.deepEqual(
		(await inFile()).providers.map(({ use }) => use),
		["exa", "brave", "searxng"],
	);
});

it("takes over a file as it is, keeps what it doesn't know, and follows it", async () => {
	const real = join(folder, "real.json");
	const theirs = { use: "tavily", depth: "basic" };
	await writeFile(real, JSON.stringify({ note: "mine", providers: [{ use: "exa", results: 5 }, theirs] }, null, "\t"));
	await symlink(real, file);
	await keep();

	const seen = await w.web(async (web) => Promise.resolve({ now: web.settings.value, file: web.file.value }));
	assert.deepEqual(seen.now.providers, [{ use: "exa", type: "auto", results: 5, freshPages: "when-needed" }]);
	assert.deepEqual(seen.file, { path: file, problem: "", unknown: ["tavily"] });

	await w.web(async (web, ctx) => web.addProvider({ provider: "brave" }, ctx));
	const written = JSON.parse(await readFile(real, "utf8")) as { note: string; providers: { use: string }[] };
	assert.equal(written.note, "mine");

	assert.deepEqual(
		written.providers.map(({ use }) => use),
		["exa", "tavily", "brave"],
	);

	assert.deepEqual(written.providers[1], theirs);
	assert.ok((await lstat(file)).isSymbolicLink());

	// Someone looks at the settings while the file changes.
	await w.web(async (web) => {
		await writeFile(real, JSON.stringify({ providers: [{ use: "searxng" }] }));
		await eventually(async () => Promise.resolve(web.settings.value.providers[0]?.use === "searxng"));
	});
});

it("keeps the last good settings while the file is broken, and refuses to change them", async () => {
	await keep();
	await writeFile(file, '{ "providers": [{ "use": "exa", "results": 900 }] }');

	await w.web(async (web, ctx) => {
		await eventually(async () => Promise.resolve(web.file.value.problem !== ""));
		await assert.rejects(web.removeProvider({ provider: "exa" }, ctx));
	});

	assert.deepEqual(await uses(), ["brave", "exa"]);
	assert.match(await readFile(file, "utf8"), /900/);

	await assert.rejects(keep("relative.json"), /full path/);
	await keep("");
	await w.web(async (web, ctx) => web.removeProvider({ provider: "exa" }, ctx));
	assert.deepEqual(await uses(), ["brave"]);
	assert.match(await readFile(file, "utf8"), /900/);
});
