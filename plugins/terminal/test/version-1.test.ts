import assert from "node:assert/strict";
import { cp, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { it } from "node:test";
import { fileURLToPath } from "node:url";
import { BACKGROUND_CONTEXT as context, type ThingId } from "@earendil-works/pi-roam/v1";
import { makeThing, Things } from "@earendil-works/pi-roam/v1/server";
import { owner, testServer } from "@earendil-works/pi-roam/v1/testing";
import { type App, AppsKind } from "../contract.ts";
import { terminalPlugin } from "../plugin.ts";

const ROOT = fileURLToPath(new URL("../", import.meta.url));

const app = (id: string, key: string): App => ({
	id,
	name: id,
	command: id,
	key,
	shows: "window",
	tells: false,
	agents: false,
});

const STORED = [app("lazygit", "mod+shift+g"), app("nvim", "mod+shift+l"), app("tests", "mod+shift+e")];

/** The plugin's server as it stored them. */
const SERVER_1 = `
import { arr, defineFacet } from "@earendil-works/pi-roam/v1";
import { thingServer } from "@earendil-works/pi-roam/v1/server";
import { App, AppsKind } from "./contract.ts";
import { terminalPlugin } from "./plugin.ts";

const Saved = terminalPlugin.thingValue(AppsKind, "saved", { version: 1, schema: arr(App), empty: [] });

export default defineFacet((host) => {
	thingServer(host, AppsKind, {
		values: [Saved],
		making: async ({ thing }, ctx) => Saved.start(thing, ${JSON.stringify(STORED)}, ctx),
		implement: ({ thing, self }) => {
			const apps = Saved.at(self, thing);
			return { apps: () => apps.value, save: async () => undefined, remove: async () => undefined };
		},
	});
});
`;

it("gives the first apps their new keys, and leaves the keys somebody chose", async (test) => {
	const old = await mkdtemp(join(tmpdir(), "terminal-version-1-"));
	test.after(async () => rm(old, { recursive: true, force: true }));

	await Promise.all(
		["contract.ts", "messages.ts", "plugin.ts", "src"].map(async (file) =>
			cp(join(ROOT, file), join(old, file), { recursive: true }),
		),
	);

	await writeFile(
		join(old, "plugin.json"),
		JSON.stringify({ name: terminalPlugin.name, version: "0.0.1", title: "Terminal", description: "Version 1." }),
	);

	await writeFile(join(old, "server.ts"), SERVER_1);

	const before = await testServer({ plugins: [old], bases: "installed" }, context);
	const pi = await before.host.root(async (ctx) => (await ctx.get(Things, {})).pi({}, ctx), context);
	let thing: ThingId;

	try {
		const by = { kind: "person", person: (await owner(before, context)).person } as const;
		const place = { workspace: pi, name: "Apps", input: {}, by };

		thing = await before.host.root(
			async (ctx) => (await makeThing(await ctx.get(Things, {}), AppsKind, place, ctx)).thing,
			context,
		);
	} finally {
		await before.stop(context);
	}

	const now = await testServer({ plugins: [ROOT], bases: "installed", dataDir: before.dataDir }, context);

	try {
		await (await now.client(await owner(now, context), context)).root(async (ctx) => {
			const { apps } = await ctx.get(AppsKind.contract, { workspace: pi, thing });
			assert.ok(apps);
			const saved = await apps.watch(ctx);

			assert.deepEqual(
				saved.value.map(({ id, key }) => [id, key]),
				[
					["lazygit", "ctrl+shift+g"],
					["nvim", "mod+shift+l"],
					["tests", "mod+shift+e"],
				],
			);

			await saved.stop();
		}, context);

		assert.deepEqual(now.errors, []);
	} finally {
		await now.close(context);
	}
});
