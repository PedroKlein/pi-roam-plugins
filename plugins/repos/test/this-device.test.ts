// People and agents who may not use This device: nothing of its folders, and nothing done on it for them.
import assert from "node:assert/strict";
import { readdir } from "node:fs/promises";
import { join } from "node:path";
import { afterEach, beforeEach, it } from "node:test";
import { LIB, SHOP } from "./shop.ts";
import { type World, world } from "./world.ts";

const NOT_HERE = /not available to the caller here/;
const REASON = "The cart. Read it before you change checkout.";
const NOTE = "A cart holds 50 lines at most.";

let w: World;

beforeEach(async () => {
	w = await world();
	await w.sessionIn(w.machine.shop);
	await w.asOwner(async (reads, ctx) => reads.add({ by: SHOP, repo: LIB, version: "1.2.0", reason: REASON }, ctx));
});

afterEach(async () => {
	await w.close();
});

it("refuses a person without Use on it", async () => {
	const folder = join(w.machine.folder, "out");

	await w.asGuest(async (reads, ctx) => {
		const by = SHOP;
		await assert.rejects(reads.add({ by, repo: LIB, version: "1.3.0", reason: REASON }, ctx), NOT_HERE);
		await assert.rejects(reads.search({ by, repo: LIB, text: "LIMIT" }, ctx), NOT_HERE);
		await assert.rejects(reads.preview({ by }, ctx), NOT_HERE);
		await assert.rejects(reads.keep({ by }, ctx), NOT_HERE);
		await assert.rejects(reads.unkeep({ by }, ctx), NOT_HERE);
		await assert.rejects(reads.save({ folder }, ctx), NOT_HERE);
		await assert.rejects(reads.load({ folder: w.machine.shop }, ctx), NOT_HERE);
	});

	assert.ok(!(await readdir(w.machine.folder)).includes("out"));
	assert.ok(!(await readdir(w.machine.shop)).includes(".roam"));
});

it("keeps a repo's own file from them, and lets them note what Roam keeps", async () => {
	await w.asOwner(async (reads, ctx) => reads.keep({ by: SHOP }, ctx));

	await w.asGuest(async (reads, ctx) => {
		const told = await reads.told({ by: SHOP }, ctx);
		assert.deepEqual(told, { by: SHOP, reads: [] });
		assert.deepEqual(await reads.told({ at: w.machine.shop }, ctx), { by: "", reads: [] });
		assert.deepEqual(await reads.check({}, ctx), [{ by: SHOP, reads: [] }]);
		await assert.rejects(reads.note({ by: SHOP, repo: LIB, text: NOTE }, ctx), /No repo here reads/);
	});

	await w.asOwner(async (reads, ctx) => reads.unkeep({ by: SHOP }, ctx));

	await w.asGuest(async (reads, ctx) => {
		await reads.note({ by: SHOP, repo: LIB, text: NOTE }, ctx);
		assert.equal(reads.notes.value[0]?.text, NOTE);
	});
});

it("refuses an agent whose session works elsewhere", async () => {
	await w.asGuest(async () => Promise.resolve());

	assert.equal(await w.prompt(), undefined);
	await assert.rejects(w.call("add", { repo: LIB, version: "1.3.0", reason: REASON, by: SHOP }), NOT_HERE);
	await assert.rejects(w.call("search", { repo: LIB, text: "LIMIT", by: SHOP }), NOT_HERE);
});
