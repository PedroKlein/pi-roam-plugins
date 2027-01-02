import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, it } from "node:test";
import { fileURLToPath } from "node:url";
import { BACKGROUND_CONTEXT as context, Workspace, withTicks } from "@earendil-works/pi-roam/v1";
import { makeThing, makeWorkspace, OneThing, Things } from "@earendil-works/pi-roam/v1/server";
import {
	TEST_MODEL_PROVIDER,
	type TestHarness,
	type TestServer,
	testHarness,
	testServer,
} from "@earendil-works/pi-roam/v1/testing";
import { fauxAssistantMessage, fauxText } from "@earendil-works/pi-roam/v1/worker";
import { type ConfigId, ConfigKind, IndexKind, Profile, Workstream } from "../contract.ts";
import { placesPlugin } from "../plugin.ts";
import { PlacesStore } from "../src/store.ts";

const ROOT = fileURLToPath(new URL("../", import.meta.url));

const BY = { kind: "plugin", plugin: placesPlugin.name } as const;

let t: TestServer;
let h: TestHarness;
let folder: string;

beforeEach(async () => {
	folder = await mkdtemp(join(tmpdir(), "places-sections-"));
	t = await testServer({ plugins: [ROOT, TEST_MODEL_PROVIDER], bases: "installed" }, context);
	h = await testHarness(t, { plugins: [ROOT] }, context);
});

afterEach(async () => {
	try {
		await h.close(context);
	} finally {
		await t.close(context);
		await rm(folder, { recursive: true, force: true });
	}
});

it("lists a config folder's skills in Roam's own skills format, manual ones too", async () => {
	await mkdir(join(folder, "skills", "go-dev"), { recursive: true });
	await mkdir(join(folder, "skills", "wayfinder"), { recursive: true });

	await writeFile(
		join(folder, "skills", "go-dev", "SKILL.md"),
		"---\nname: go-dev\ndescription: Go & <idioms>.\n---\n",
	);

	await writeFile(
		join(folder, "skills", "wayfinder", "SKILL.md"),
		"---\nname: wayfinder\ndescription: Find the way.\ndisable-model-invocation: true\n---\n",
	);

	const thing = await t.host.root(async (ctx) => {
		const things = await ctx.get(Things, {});

		const config = { workspace: h.workspace, name: "Config", input: { folder }, by: BY };

		return (await makeThing(things, ConfigKind, config, ctx)).thing;
	}, context);

	await h.held(thing, () => true, context);
	h.respond([fauxAssistantMessage([fauxText("ok")])]);
	assert.equal((await h.ask("Hi.", context)).status, "done");

	const sections = h.sections();

	assert.equal(
		sections.get("pedroklein-places-skills"),
		[
			"The following skills provide specialized instructions for specific tasks.",
			"Use the read tool to load a skill's file when the task matches its description.",
			"Resolve relative paths against the skill's directory (parent of SKILL.md). Use absolute paths in tool calls.",
			"",
			"<available_skills>",
			"  <skill>",
			"    <name>go-dev</name>",
			"    <description>Go &amp; &lt;idioms&gt;.</description>",
			`    <location>${join(folder, "skills", "go-dev", "SKILL.md")}</location>`,
			"  </skill>",
			"  <skill>",
			"    <name>wayfinder</name>",
			"    <description>Find the way.</description>",
			`    <location>${join(folder, "skills", "wayfinder", "SKILL.md")}</location>`,
			"  </skill>",
			"</available_skills>",
		].join("\n"),
	);

	assert.equal(sections.has("pedroklein-places-config"), false);
});

it("applies a changed instructions.md with the next prompt, but not a changed place.json", async (test) => {
	await writeFile(join(folder, "instructions.md"), "Old rules.");

	const work = await t.host.root(async (ctx) => {
		const things = await ctx.get(Things, {});
		const root = await things.pi({}, ctx);
		const at = { workspace: root, name: "Work", input: { configFolder: folder }, by: BY };
		const { workspace } = await makeWorkspace(things, Profile, at, ctx);
		const held = withTicks(await ctx.get(Workspace, { workspace: root }), "move");
		await held?.moveWorkspace({ workspace: h.workspace, to: workspace }, ctx);

		return workspace;
	}, context);

	const stored = async () =>
		t.host.root(async (ctx) => {
			const store = await ctx.get(PlacesStore, {});
			const { config } = await store.thingsAt({ workspace: work }, ctx);
			const items = (await store.managedOf({ workspace: work }, ctx)).map(({ fingerprint }) => fingerprint);

			return { config: config as ConfigId, items };
		}, context);

	const made = async (text: RegExp): Promise<void> => {
		const { items } = await stored();
		assert.equal(items.length, 1, items.join("\n"));
		assert.match(items[0] ?? "", text);
	};

	await test.waitFor(async () => made(/Old rules/));
	await writeFile(join(folder, "instructions.md"), "New rules.");
	await writeFile(join(folder, "place.json"), JSON.stringify({ mcp: { docs: { url: "https://docs.dev/mcp" } } }));

	await h.held((await stored()).config, () => true, context);
	h.respond([fauxAssistantMessage([fauxText("ok")])]);
	assert.equal((await h.ask("Hi.", context)).status, "done");
	await made(/New rules/);
});

it("shows the instructions of places without a config folder among what a session gets", async () => {
	await writeFile(join(folder, "instructions.md"), "The team's rules.");

	const layers = await t.host.root(async (ctx) => {
		const things = await ctx.get(Things, {});
		const pi = await things.pi({}, ctx);
		const profile = { workspace: pi, name: "Work", input: { instructions: "Answer in German." }, by: BY };
		const { workspace: work } = await makeWorkspace(things, Profile, profile, ctx);
		const shop = { workspace: work, name: "Shop", input: { configFolder: folder }, by: BY };
		const { workspace } = await makeWorkspace(things, Workstream, shop, ctx);
		const index = (await ctx.get(OneThing, { kind: IndexKind.name })).thing.value;
		const read = withTicks(await ctx.get(IndexKind.contract, { workspace: pi, thing: index }), "read");

		return read?.layers({ workspace }, ctx);
	}, context);

	assert.deepEqual(
		layers?.map(({ name, instructions, here }) => ({ name, instructions, here })),
		[
			{ name: "Work", instructions: "Answer in German.", here: false },
			{ name: "Shop", instructions: "The team's rules.", here: true },
		],
	);
});
