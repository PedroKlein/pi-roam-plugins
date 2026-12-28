// A repo that keeps what it reads in its own `.roam/repos.json`, as its sessions and the page's owner meet it.
import assert from "node:assert/strict";
import { access, mkdir, readFile, symlink, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { afterEach, beforeEach, it } from "node:test";
import { LIB, SHOP } from "./shop.ts";
import { type World, world } from "./world.ts";

const REASON = "The cart. Read it before you change checkout.";
const NOTE = "A cart holds 50 lines at most.";
const LISTED = { repo: LIB, version: "v1.2.0", reason: REASON, package: "@acme/lib" };

let w: World;

beforeEach(async () => {
	w = await world();
});

afterEach(async () => {
	await w.close();
});

it("moves the list into the repo, where agents then change it, and back", async () => {
	const { shop } = w.machine;
	await w.sessionIn(shop);
	await w.call("add", { repo: LIB, version: "1.2.0", reason: REASON });
	await w.call("note", { repo: LIB, text: NOTE });

	const { text, stays } = await w.asOwner(async (reads, ctx) => reads.preview({ by: SHOP }, ctx));
	assert.deepEqual(stays, []);
	await w.asOwner(async (reads, ctx) => reads.keep({ by: SHOP }, ctx));
	assert.equal(await readFile(fileIn(shop), "utf8"), text);

	const [note] = (await listIn(shop)).at(0)?.notes ?? [];
	assert.equal(note?.text, NOTE);
	assert.doesNotMatch(text, new RegExp(w.machine.folder));
	assert.deepEqual(await w.stored(), { reads: [], notes: [] });

	const told = (await w.prompt()) ?? "";
	assert.ok(told.includes(`- ${LIB} at v1.2.0: ${w.machine.lib("1.2.0")}\n  ${REASON}`), told);
	assert.match(told, /1 note\n/);
	assert.ok(told.includes(`keeps this list in ${fileIn(shop)}`), told);

	const added = await w.call("add", { repo: LIB, version: "1.3.0", reason: "How a cart fills." });
	assert.equal((added as { file?: string }).file, fileIn(shop));
	const { notes } = (await w.call("notes", { repo: LIB })) as { notes: { id: string }[] };
	await w.call("note", { repo: LIB, text: "A cart holds 50 lines.", replaces: notes[0]?.id });

	assert.deepEqual(
		(await listIn(shop)).map(({ version, reason, notes: own }) => [version, reason, own?.map((n) => n.text)]),
		[["v1.3.0", "How a cart fills.", ["A cart holds 50 lines."]]],
	);

	assert.deepEqual((await w.call("search", { repo: LIB, text: "VERSION" })) as object, {
		path: w.machine.lib("1.3.0"),
		lines: ['cart.ts:2:export const VERSION = "1.3.0";'],
	});

	await w.asOwner(async (reads, ctx) => reads.unkeep({ by: SHOP }, ctx));
	await assert.rejects(access(join(shop, ".roam")));

	const { reads, notes: back } = await w.stored();
	assert.deepEqual([reads[0]?.version, back[0]?.text], ["v1.3.0", "A cart holds 50 lines."]);

	await w.asOwner(async (thing, ctx) => thing.keep({ by: SHOP }, ctx));
	await w.call("remove", { repo: LIB });
	assert.deepEqual(await listIn(shop), []);
	assert.equal(await w.prompt(), undefined);
});

it("reads a file that came with the repo, and gets its code when asked", async () => {
	const { shop } = w.machine;
	await write(shop, { reads: [{ ...LISTED, notes: [{ on: "2026-12-26", text: NOTE }] }] });
	await w.machine.commit(shop);
	await w.sessionIn(shop);
	assert.deepEqual(await w.readers(), []);

	assert.match((await w.prompt()) ?? "", /not on this machine yet/);

	const [reader] = await w.readers();
	assert.equal(reader?.file?.committed, true);

	assert.deepEqual(
		[reader.reads[0]?.inFile, reader.reads[0]?.path, reader.reads[0]?.notes[0]?.text],
		[true, "", NOTE],
	);

	await w.call("add", LISTED);
	assert.ok(((await w.prompt()) ?? "").includes(w.machine.lib("1.2.0")));
	assert.equal((await w.readers())[0]?.file?.committed, true);
});

it("changes the file of the checkout it works in, and reads the default one's until that branch has it", async () => {
	const { shop } = w.machine;
	await w.machine.commit(shop);
	const branch = await w.machine.branch("refunds");
	await w.sessionIn(branch);
	await w.call("add", { repo: LIB, version: "1.2.0", reason: REASON });
	await w.asOwner(async (reads, ctx) => reads.keep({ by: SHOP }, ctx));
	assert.ok(((await w.prompt()) ?? "").includes(fileIn(shop)));

	await write(branch, { reads: [LISTED] });
	await w.call("note", { repo: LIB, text: NOTE });
	assert.equal((await listIn(branch))[0]?.notes?.[0]?.text, NOTE);
	assert.equal((await listIn(shop))[0]?.notes, undefined);
});

it("keeps a private repo out of the file of a public one", async () => {
	const { shop } = w.machine;
	await w.machine.publish(SHOP);
	await w.sessionIn(shop);
	await w.call("add", { repo: LIB, version: "1.2.0", reason: REASON });

	const move = await w.asOwner(async (reads, ctx) => reads.preview({ by: SHOP }, ctx));
	assert.deepEqual([move.stays, move.visibility], [[LIB], "public"]);
	await w.asOwner(async (reads, ctx) => reads.keep({ by: SHOP }, ctx));

	const again = await w.call("add", { repo: LIB, version: "1.3.0", reason: REASON });
	assert.equal((again as { file?: string }).file, undefined);
	await w.call("note", { repo: LIB, text: NOTE });
	assert.deepEqual(await listIn(shop), []);
	assert.ok(((await w.prompt()) ?? "").includes(`- ${LIB} at v1.3.0`));

	assert.deepEqual(
		(await w.readers())[0]?.reads.map(({ inFile, unpublished }) => [inFile, unpublished]),
		[[false, true]],
	);
});

it("puts a public repo in the file of a public one", async () => {
	await w.machine.publish(SHOP);
	await w.machine.publish(LIB);
	await w.sessionIn(w.machine.shop);
	await w.call("add", { repo: LIB, version: "1.2.0", reason: REASON });
	await w.asOwner(async (reads, ctx) => reads.keep({ by: SHOP }, ctx));
	assert.deepEqual(await listIn(w.machine.shop), [LISTED]);
});

it("says what is wrong with a file and leaves it as it is", async () => {
	const { shop } = w.machine;
	await mkdir(join(shop, ".roam"));
	await writeFile(fileIn(shop), "<<<<<<< HEAD\n");
	await w.sessionIn(shop);
	assert.match((await w.prompt()) ?? "", /isn't valid JSON/);
	await assert.rejects(w.call("add", { repo: LIB, version: "1.2.0", reason: REASON }), /isn't valid JSON/);
	await assert.rejects(w.call("note", { repo: LIB, text: NOTE }), /isn't valid JSON/);
	assert.equal(await readFile(fileIn(shop), "utf8"), "<<<<<<< HEAD\n");
});

it("doesn't write through a link in the repo", async () => {
	const { shop, folder } = w.machine;
	await mkdir(join(folder, "outside"));
	await symlink(join(folder, "outside"), join(shop, ".roam"));
	await w.sessionIn(shop);
	await w.call("add", { repo: LIB, version: "1.2.0", reason: REASON });
	await assert.rejects(w.asOwner(async (reads, ctx) => reads.keep({ by: SHOP }, ctx)));
	await assert.rejects(access(join(folder, "outside", "repos.json")));
	assert.equal((await w.stored()).reads.length, 1);
});

it("keeps every note of a script that leaves several at once", async () => {
	const { shop } = w.machine;
	await write(shop, { reads: [LISTED] });
	await w.sessionIn(shop);

	const note = (text: string): string =>
		`tools.pedroklein__repos__reads__note(${JSON.stringify({ repo: LIB, text })})`;

	await w.script(`await Promise.all([${["One.", "Two.", "Three."].map(note).join(", ")}]); return {};`);
	assert.deepEqual((await listIn(shop))[0]?.notes?.map(({ text }) => text).toSorted(), ["One.", "Three.", "Two."]);
});

interface InFile {
	readonly repo: string;
	readonly version?: string;
	readonly reason: string;
	readonly notes?: readonly { readonly on: string; readonly text: string }[];
}

function fileIn(folder: string): string {
	return join(folder, ".roam", "repos.json");
}

async function listIn(folder: string): Promise<readonly InFile[]> {
	return (JSON.parse(await readFile(fileIn(folder), "utf8")) as { reads: InFile[] }).reads;
}

async function write(folder: string, list: { readonly reads: readonly InFile[] }): Promise<void> {
	await mkdir(join(folder, ".roam"), { recursive: true });
	await writeFile(fileIn(folder), JSON.stringify(list));
}
