// An agent whose session works on a machine the server can't read, such as a sandbox: it clones there, beside its checkout.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { afterEach, beforeEach, it } from "node:test";
import { LIB, SHOP } from "./shop.ts";
import { type World, world } from "./world.ts";

const FOLDER = LIB.replaceAll("/", "_");
const REASON = "The cart. Read it before you change checkout.";

let w: World;
let clones: string;

beforeEach(async () => {
	w = await world();
	await w.machine.serve();
	await w.sessionInBox(w.machine.shop);
	await w.asGuest(async () => Promise.resolve());
	clones = join(w.machine.shop, ".git", "repos");
});

afterEach(async () => {
	await w.close();
});

it("adds a repo at the version it asks for", async () => {
	const path = join(clones, `${FOLDER}@v1.2.0`);
	const read = { by: SHOP, repo: LIB, version: "v1.2.0", reason: REASON, package: "@acme/lib" };

	assert.deepEqual(await w.call("add", { repo: LIB, version: "1.2.0", reason: REASON }), { read, path });
	assert.match(await readFile(join(path, "cart.ts"), "utf8"), /VERSION = "1.2.0"/);
	assert.deepEqual((await w.stored()).reads, [read]);
	assert.match((await w.prompt()) ?? "", new RegExp(`${LIB} at v1.2.0: ${path}`));
});

it("reads the default branch without a version", async () => {
	await w.call("add", { repo: LIB, reason: REASON });

	assert.match(await readFile(join(clones, `${FOLDER}@HEAD`, "cart.ts"), "utf8"), /VERSION = "1.3.0"/);
});

it("gets a repo others added when it searches it, once for searches at a time", async () => {
	await w.asOwner(async (reads, ctx) => reads.add({ by: SHOP, repo: LIB, version: "1.2.0", reason: REASON }, ctx));

	assert.match((await w.prompt()) ?? "", new RegExp(`${LIB} at v1.2.0: not on this machine yet\n.*\n.*search`));

	const path = join(clones, `${FOLDER}@v1.2.0`);

	const search = (text: string): string =>
		`tools.pedroklein__repos__reads__search(${JSON.stringify({ repo: LIB, text })})`;

	assert.deepEqual(
		await w.script(`return await Promise.all([${search("LIMIT")}, ${search("VERSION")}, ${search("nowhere")}]);`),
		[
			{ path, lines: ["cart.ts:1:export const LIMIT = 50;"] },
			{ path, lines: ['cart.ts:2:export const VERSION = "1.2.0";'] },
			{ path, lines: [] },
		],
	);
});

it("says why it can't get one, and keeps it off the list", async () => {
	await assert.rejects(w.call("add", { repo: LIB, version: "9.9.9", reason: REASON }), /9\.9\.9/);
	assert.deepEqual((await w.stored()).reads, []);
});

it("takes notes on it and takes it off the list", async () => {
	await w.call("add", { repo: LIB, version: "1.2.0", reason: REASON });
	await w.call("note", { repo: LIB, text: "A cart holds 50 lines at most." });
	assert.equal((await w.stored()).notes[0]?.version, "v1.2.0");

	await w.call("remove", { repo: LIB });
	assert.deepEqual((await w.stored()).reads, []);
});
