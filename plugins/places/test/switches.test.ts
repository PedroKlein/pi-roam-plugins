import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { it } from "node:test";
import { fileURLToPath } from "node:url";
import { BACKGROUND_CONTEXT as context, idOf, ThingsList } from "@earendil-works/pi-roam/v1";
import { toolSwitches } from "@earendil-works/pi-roam/v1/harness";
import { Things } from "@earendil-works/pi-roam/v1/server";
import { owner, type TestServer, testServer } from "@earendil-works/pi-roam/v1/testing";
import { ToolsKind } from "../contract.ts";
import { placesPlugin } from "../plugin.ts";

const ROOT = fileURLToPath(new URL("../", import.meta.url));

/** The switches at version 1, before import, export, references and connections. */
const SWITCHES_1 = ["search", "read", "remember", "track", "untrack"] as const;
const ToolsKind1 = placesPlugin.thing("tools", toolSwitches(SWITCHES_1, "Profiles and Workstreams"));

/** The plugin's server as it stored them. */
const SERVER_1 = `
import { defineFacet, plugin } from "@earendil-works/pi-roam/v1";
import { switchesValue, toolSwitches } from "@earendil-works/pi-roam/v1/harness";
import { serveToolSwitches } from "@earendil-works/pi-roam/v1/server/harness";

const SWITCHES = ${JSON.stringify(SWITCHES_1)};
const places = plugin("${placesPlugin.name}");
const Tools = places.thing("tools", toolSwitches(SWITCHES, "Profiles and Workstreams"));

export default defineFacet((host) => {
	serveToolSwitches(host, Tools, SWITCHES, places.thingValue(Tools, "switches", switchesValue(SWITCHES)));
});
`;

/** A flip both versions' types take: a switch only one has is checked by its server. */
interface Flip {
	readonly tool: (typeof SWITCHES_1)[number];
	readonly on: boolean;
}

/** The switches off in Global as the owner sees them, after `flip` turned one off or on. */
async function switchesOff(
	t: TestServer,
	Kind: typeof ToolsKind | typeof ToolsKind1,
	flip?: { readonly tool: string; readonly on: boolean },
): Promise<readonly string[]> {
	const workspace = await t.host.root(async (ctx) => (await ctx.get(Things, {})).pi({}, ctx), context);
	const link = await t.client(await owner(t, context), context);

	return link.root(async (ctx) => {
		const { list } = await ctx.get(ThingsList, { workspace, kind: Kind.name, from: "" });
		const listed = await list.watch(ctx);
		const [row] = listed.value.rows;
		await listed.stop();
		assert.ok(row);
		const thing = idOf(Kind, row);
		assert.ok(thing);
		const switches = await ctx.get(Kind.contract, { workspace, thing });

		if (flip !== undefined) {
			await switches.switchTool?.(flip as Flip, ctx);
		}

		assert.ok(switches.disabled);
		const disabled = await switches.disabled.watch(ctx);
		const off = disabled.value;
		await disabled.stop();

		return off;
	}, context);
}

it("keeps the switches version 1 stored, and flips the ones added since", async (test) => {
	const old = await mkdtemp(join(tmpdir(), "places-version-1-"));
	test.after(async () => rm(old, { recursive: true, force: true }));

	await writeFile(
		join(old, "plugin.json"),
		JSON.stringify({ name: placesPlugin.name, version: "0.0.1", title: "Places", description: "Version 1." }),
	);

	await writeFile(join(old, "server.ts"), SERVER_1);

	const before = await testServer({ plugins: [old], bases: "installed" }, context);

	try {
		assert.deepEqual(await switchesOff(before, ToolsKind1, { tool: "remember", on: false }), ["remember"]);
	} finally {
		await before.stop(context);
	}

	const now = await testServer({ plugins: [ROOT], bases: "installed", dataDir: before.dataDir }, context);

	try {
		assert.deepEqual(await switchesOff(now, ToolsKind), ["remember"]);
		assert.deepEqual(await switchesOff(now, ToolsKind, { tool: "connect", on: false }), ["remember", "connect"]);
		assert.deepEqual(now.errors, []);
	} finally {
		await now.close(context);
	}
});
