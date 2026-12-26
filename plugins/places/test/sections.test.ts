import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, it } from "node:test";
import { fileURLToPath } from "node:url";
import { BACKGROUND_CONTEXT as context } from "@earendil-works/pi-roam/v1";
import { makeThing, Things } from "@earendil-works/pi-roam/v1/server";
import {
	TEST_MODEL_PROVIDER,
	type TestHarness,
	type TestServer,
	testHarness,
	testServer,
} from "@earendil-works/pi-roam/v1/testing";
import { fauxAssistantMessage, fauxText } from "@earendil-works/pi-roam/v1/worker";
import { ConfigKind } from "../contract.ts";
import { placesPlugin } from "../plugin.ts";

const ROOT = fileURLToPath(new URL("../", import.meta.url));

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

		try {
			const by = { kind: "plugin", plugin: placesPlugin.name } as const;

			return (
				await makeThing(things, ConfigKind, { workspace: h.workspace, name: "Config", input: { folder }, by }, ctx)
			).thing;
		} finally {
			things.release();
		}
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
