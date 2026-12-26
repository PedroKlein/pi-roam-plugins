// A session in a repo that reads another one, as its agent meets it: the prompt, the tools and `repos.json`.
import assert from "node:assert/strict";
import { mkdir, readFile, rm } from "node:fs/promises";
import { join } from "node:path";
import { afterEach, beforeEach, it } from "node:test";
import { fileURLToPath } from "node:url";
import { BACKGROUND_CONTEXT as context, withTicks } from "@earendil-works/pi-roam/v1";
import { type MachineId, ThisDevice } from "@earendil-works/pi-roam/v1/environments";
import { makeThing, OneThing, Things } from "@earendil-works/pi-roam/v1/server";
import {
	builtInPlugin,
	ids,
	owner,
	TEST_MODEL_PROVIDER,
	type TestHarness,
	type TestServer,
	testHarness,
	testServer,
} from "@earendil-works/pi-roam/v1/testing";
import { fauxAssistantMessage, fauxText, fauxToolCall } from "@earendil-works/pi-roam/v1/worker";
import { type ReadsId, ReadsKind } from "../contract.ts";
import { reposPlugin } from "../plugin.ts";
import { LIB, SHOP, type Shop, shopMachine } from "./shop.ts";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const REASON = "The cart. Read it before you change checkout.";

let machine: Shop;
let t: TestServer;
let h: TestHarness | undefined;
let thing: ReadsId;

beforeEach(async () => {
	machine = await shopMachine();
	t = await testServer({ plugins: [ROOT, TEST_MODEL_PROVIDER], bases: "installed" }, context);
});

afterEach(async () => {
	await h?.close(context);
	h = undefined;
	await t.close(context);
	await machine.close();
});

it("tells a session what its repo reads, and lets it search and leave notes", async () => {
	await sessionIn(machine.shop);
	assert.equal(await prompt(), undefined);

	const added = await call("add", { repo: `https://${LIB}`, version: "1.2.0", reason: REASON });
	assert.equal((added as { path: string }).path, machine.lib("1.2.0"));

	const told = (await prompt()) ?? "";
	assert.ok(told.includes("Repos that acme/shop reads. Read these for context. Don't change them."), told);
	assert.ok(told.includes(`- ${LIB} at v1.2.0: ${machine.lib("1.2.0")}\n  ${REASON}`), told);
	assert.doesNotMatch(told, /note:|1 note|now uses/);

	assert.deepEqual(await call("search", { repo: LIB, text: "LIMIT = [0-9]+" }), {
		path: machine.lib("1.2.0"),
		lines: ["cart.ts:1:export const LIMIT = 50;"],
	});

	assert.deepEqual(await call("search", { repo: LIB, text: "refund" }), { path: machine.lib("1.2.0"), lines: [] });

	await call("note", { repo: LIB, text: "A cart holds 50 lines at most." });
	assert.match((await prompt()) ?? "", /1 note\n/);

	const { notes } = (await call("notes", { repo: LIB })) as { notes: { id: string; text: string; version: string }[] };

	assert.deepEqual(
		notes.map(({ text, version }) => ({ text, version })),
		[{ text: "A cart holds 50 lines at most.", version: "v1.2.0" }],
	);

	await call("note", { repo: LIB, text: "A cart holds 50 lines.", replaces: notes[0]?.id });
	const corrected = (await call("notes", { repo: LIB })) as { notes: { text: string }[] };

	assert.deepEqual(
		corrected.notes.map(({ text }) => text),
		["A cart holds 50 lines."],
	);

	await call("remove", { repo: LIB });
	assert.equal(await prompt(), undefined);
});

it("warns once the repo uses another version, until it is read at that one", async () => {
	await sessionIn(machine.shop);
	await call("add", { repo: LIB, version: "1.2.0", reason: REASON });
	assert.doesNotMatch((await prompt()) ?? "", /now uses/);

	await machine.dependsOn("^1.3.0");
	assert.match((await prompt()) ?? "", /This repo now uses 1\.3\.0\./);

	await call("add", { repo: LIB, version: "1.3.0", reason: REASON });
	const told = (await prompt()) ?? "";
	assert.ok(told.includes(`- ${LIB} at v1.3.0: ${machine.lib("1.3.0")}`), told);
	assert.doesNotMatch(told, /now uses|v1\.2\.0/);
});

it("says what is wrong with a version that doesn't exist", async () => {
	await sessionIn(machine.shop);
	await assert.rejects(call("add", { repo: LIB, version: "9.9.9", reason: REASON }), /has no such version/);
	assert.equal(await prompt(), undefined);
});

it("tells a session elsewhere nothing, which can still add for a repo it names", async () => {
	const elsewhere = join(machine.folder, "elsewhere");
	await mkdir(elsewhere);
	await sessionIn(elsewhere);

	await assert.rejects(call("add", { repo: LIB, reason: REASON }), /say which repo reads it/);
	await call("add", { repo: LIB, version: "1.2.0", reason: REASON, by: SHOP });
	assert.equal(await prompt(), undefined);
});

it("shares what is read and the notes as a repos.json, without this machine's folders", async () => {
	await sessionIn(machine.shop);
	await call("add", { repo: LIB, version: "1.2.0", reason: REASON });
	await call("note", { repo: LIB, text: "A cart holds 50 lines at most." });

	const folder = join(machine.folder, "shared");
	await files("save", folder);
	const text = await readFile(join(folder, "repos.json"), "utf8");
	assert.doesNotMatch(text, new RegExp(machine.folder));

	assert.deepEqual((JSON.parse(text) as { reads: unknown }).reads, [
		{ by: SHOP, repo: LIB, version: "v1.2.0", reason: REASON, package: "@acme/lib" },
	]);

	await call("remove", { repo: LIB });
	await rm(machine.lib("1.2.0"), { recursive: true });
	await files("load", folder);

	const told = (await prompt()) ?? "";
	assert.ok(told.includes(`- ${LIB} at v1.2.0: not on this machine yet`), told);
	assert.match(told, /1 note\n/);
});

async function sessionIn(folder: string): Promise<void> {
	const device = await t.host.root(
		async (ctx) => (await ctx.get(OneThing, { kind: ThisDevice.name })).thing.value as MachineId,
		context,
	);

	h = await testHarness(
		t,
		{ plugins: [ROOT, builtInPlugin("environments")], location: { machine: device, folder: ids.folder(folder) } },
		context,
	);

	const { workspace } = h;

	thing = await t.host.root(async (ctx) => {
		const by = { kind: "plugin", plugin: reposPlugin.name } as const;

		return (await makeThing(await ctx.get(Things, {}), ReadsKind, { workspace, name: "Repos", input: {}, by }, ctx))
			.thing;
	}, context);

	await h.held(thing, () => true, context);
}

/** Works with the thing as the Pi's owner does on its page. */
async function files(method: "save" | "load", folder: string): Promise<void> {
	assert.ok(h);
	const { workspace } = h;
	const client = await t.client(await owner(t, context), context);

	await client.root(async (ctx) => {
		const reads = withTicks(await ctx.get(ReadsKind.contract, { workspace, thing }), "files");
		assert.ok(reads);
		await reads[method]({ folder }, ctx);
	}, context);
}

/** What the plugin tells the agent at its next request. */
async function prompt(): Promise<string | undefined> {
	assert.ok(h);
	h.respond([fauxAssistantMessage([fauxText("ok")])]);
	assert.equal((await h.ask("Hi.", context)).status, "done");
	assert.deepEqual(h.errors, []);
	const text = h.sections().get("pedroklein-repos");

	return text === "" ? undefined : text;
}

async function call(tool: string, args: object): Promise<unknown> {
	assert.ok(h);
	const code = `return await tools.pedroklein__repos__reads__${tool}(${JSON.stringify(args)});`;

	h.respond([
		fauxAssistantMessage([fauxToolCall("codemode", { code })], { stopReason: "toolUse" }),
		fauxAssistantMessage([fauxText("ok")]),
	]);

	assert.equal((await h.ask(tool, context)).status, "done");
	const [result] = h.results().slice(-1);

	if (result === undefined || result.isError) {
		throw new Error(result?.text ?? "no result");
	}

	return JSON.parse(result.text.slice(result.text.indexOf("Output:") + 7));
}
