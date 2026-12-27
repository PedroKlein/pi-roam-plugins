// A session in a repo that reads another one, as its agent meets it: the prompt, the tools and `repos.json`.
import assert from "node:assert/strict";
import { mkdir, readFile, rm } from "node:fs/promises";
import { join } from "node:path";
import { afterEach, beforeEach, it } from "node:test";
import { LIB, SHOP } from "./shop.ts";
import { type World, world } from "./world.ts";

const REASON = "The cart. Read it before you change checkout.";

let w: World;

beforeEach(async () => {
	w = await world();
});

afterEach(async () => {
	await w.close();
});

it("tells a session what its repo reads, and lets it search and leave notes", async () => {
	await w.sessionIn(w.machine.shop);
	assert.equal(await w.prompt(), undefined);

	const added = await w.call("add", { repo: `https://${LIB}`, version: "1.2.0", reason: REASON });
	assert.equal((added as { path: string }).path, w.machine.lib("1.2.0"));

	const told = (await w.prompt()) ?? "";
	assert.ok(told.includes("Repos that acme/shop reads. Read these for context. Don't change them."), told);
	assert.ok(told.includes(`- ${LIB} at v1.2.0: ${w.machine.lib("1.2.0")}\n  ${REASON}`), told);
	assert.doesNotMatch(told, /note:|1 note|now uses/);

	assert.deepEqual(await w.call("search", { repo: LIB, text: "LIMIT = [0-9]+" }), {
		path: w.machine.lib("1.2.0"),
		lines: ["cart.ts:1:export const LIMIT = 50;"],
	});

	assert.deepEqual(await w.call("search", { repo: LIB, text: "refund" }), { path: w.machine.lib("1.2.0"), lines: [] });

	await w.call("note", { repo: LIB, text: "A cart holds 50 lines at most." });
	assert.match((await w.prompt()) ?? "", /1 note\n/);

	const { notes } = (await w.call("notes", { repo: LIB })) as {
		notes: { id: string; text: string; version: string }[];
	};

	assert.deepEqual(
		notes.map(({ text, version }) => ({ text, version })),
		[{ text: "A cart holds 50 lines at most.", version: "v1.2.0" }],
	);

	await w.call("note", { repo: LIB, text: "A cart holds 50 lines.", replaces: notes[0]?.id });
	const corrected = (await w.call("notes", { repo: LIB })) as { notes: { text: string }[] };

	assert.deepEqual(
		corrected.notes.map(({ text }) => text),
		["A cart holds 50 lines."],
	);

	await w.call("remove", { repo: LIB });
	assert.equal(await w.prompt(), undefined);
});

it("warns once the repo uses another version, until it is read at that one", async () => {
	await w.sessionIn(w.machine.shop);
	await w.call("add", { repo: LIB, version: "1.2.0", reason: REASON });
	assert.doesNotMatch((await w.prompt()) ?? "", /now uses/);

	await w.machine.dependsOn("^1.3.0");
	assert.match((await w.prompt()) ?? "", /This repo now uses 1\.3\.0\./);

	await w.call("add", { repo: LIB, version: "1.3.0", reason: REASON });
	const told = (await w.prompt()) ?? "";
	assert.ok(told.includes(`- ${LIB} at v1.3.0: ${w.machine.lib("1.3.0")}`), told);
	assert.doesNotMatch(told, /now uses|v1\.2\.0/);
});

it("says what is wrong with a version that doesn't exist", async () => {
	await w.sessionIn(w.machine.shop);
	await assert.rejects(w.call("add", { repo: LIB, version: "9.9.9", reason: REASON }), /has no such version/);
	assert.equal(await w.prompt(), undefined);
});

it("tells a session elsewhere nothing, which can still add for a repo it names", async () => {
	const elsewhere = join(w.machine.folder, "elsewhere");
	await mkdir(elsewhere);
	await w.sessionIn(elsewhere);

	await assert.rejects(w.call("add", { repo: LIB, reason: REASON }), /say which repo reads it/);
	await w.call("add", { repo: LIB, version: "1.2.0", reason: REASON, by: SHOP });
	assert.equal(await w.prompt(), undefined);
});

it("shares what is read and the notes as a repos.json, without this machine's folders", async () => {
	await w.sessionIn(w.machine.shop);
	await w.call("add", { repo: LIB, version: "1.2.0", reason: REASON });
	await w.call("note", { repo: LIB, text: "A cart holds 50 lines at most." });

	const folder = join(w.machine.folder, "shared");
	await w.asOwner(async (reads, ctx) => reads.save({ folder }, ctx));
	const text = await readFile(join(folder, "repos.json"), "utf8");
	assert.doesNotMatch(text, new RegExp(w.machine.folder));

	assert.deepEqual((JSON.parse(text) as { reads: unknown }).reads, [
		{ by: SHOP, repo: LIB, version: "v1.2.0", reason: REASON, package: "@acme/lib" },
	]);

	await w.call("remove", { repo: LIB });
	await rm(w.machine.lib("1.2.0"), { recursive: true });
	await w.asOwner(async (reads, ctx) => reads.load({ folder }, ctx));

	const told = (await w.prompt()) ?? "";
	assert.ok(told.includes(`- ${LIB} at v1.2.0: not on this machine yet`), told);
	assert.match(told, /1 note\n/);
});
