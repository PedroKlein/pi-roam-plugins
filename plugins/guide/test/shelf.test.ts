// Which plugins Guide says are here, for whom, and whose place is whose.
import assert from "node:assert/strict";
import { readdir } from "node:fs/promises";
import { afterEach, it } from "node:test";
import {
	BACKGROUND_CONTEXT as context,
	idOf,
	participant,
	ThingsList,
	until,
	Workspace,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import { ControlPlugins } from "@earendil-works/pi-roam/v1/control";
import { person, within } from "@earendil-works/pi-roam/v1/testing";
// eslint-disable-next-line no-restricted-imports -- the test gives the real Web plugin a key; Guide itself imports nothing
import { WebKind } from "../../web/contract.ts";
import { Bench, Shelf } from "../contract.ts";
import { as, folderOfPlugin, must, newHome, newWorld, stageOf, type World } from "./world.ts";

let w: World | undefined;

afterEach(async () => {
	await w?.server.close(context);
	w = undefined;
});

const started = async (...plugins: readonly string[]): Promise<World> => {
	w = await newWorld(plugins.map(folderOfPlugin));

	return w;
};

it("says which plugins are on, off or missing, and follows an owner who adds one", async () => {
	const world = await started("titles");

	await as(world, world.owner, async (ctx) => {
		const { plugins } = await ctx.get(Shelf, {});
		const stateOf = (id: string) => plugins.value.find((row) => row.id === id)?.state;
		assert.deepEqual([stateOf("titles"), stateOf("tree")], ["on", "missing"]);

		const control = await ctx.get(ControlPlugins, {});
		const source = must(await (await ctx.get(Bench, {})).folder({ id: "tree" }, ctx));
		const found = await control.lookUp({ source }, ctx);
		assert.ok(found.kind === "ready");
		await control.install({ ticket: found.ticket, turnOn: found.offered }, ctx);
		await until(plugins, () => stateOf("tree") === "on", within("Tree on", ctx));

		await control.switch({ plugins: found.plugins.map(({ name }) => name), on: false }, ctx);
		await until(plugins, () => stateOf("tree") === "off", within("Tree off", ctx));
	});
});

it("knows every plugin of this repository, each with a picture", async () => {
	const world = await started();

	await as(world, world.owner, async (ctx) => {
		const shelf = await ctx.get(Shelf, {});
		const known = shelf.plugins.value.map((row) => row.id);
		const beside = await readdir(folderOfPlugin("."), { withFileTypes: true });
		const folders = beside.filter((each) => each.isDirectory() && each.name !== "guide").map(({ name }) => name);
		assert.deepEqual(known.toSorted(), folders.toSorted());
		const without = [];

		for (const id of ["demo" as const, ...known]) {
			if ((await shelf.picture({ id }, ctx))?.startsWith("data:image/webp;base64,") !== true) {
				without.push(id);
			}
		}

		assert.deepEqual(without, []);
	});
});

it("looks things up on this device for owners only", async () => {
	const world = await started();
	const ben = await person(world.server, { name: "Ben", in: [world.pi], role: participant }, context);

	await assert.rejects(as(world, ben, async (ctx) => ctx.get(Bench, {})));

	assert.ok(await as(world, world.owner, async (ctx) => (await ctx.get(Bench, {})).check({ need: "git" }, ctx)));
});

it("knows a person's own place until it is gone", async () => {
	const world = await started();
	const ben = await person(world.server, { name: "Ben", in: [world.pi], role: participant }, context);
	const homeOf = async (who: typeof ben) => as(world, who, async (ctx) => (await ctx.get(Shelf, {})).home({}, ctx));

	assert.equal(await homeOf(world.owner), null);
	const home = await newHome(world, world.owner);
	assert.equal(await homeOf(world.owner), home);
	assert.equal(await homeOf(ben), null);
	await as(world, world.owner, async (ctx) => stageOf(home, ctx));

	await as(world, world.owner, async (ctx) => {
		await must(withTicks(await ctx.get(Workspace, { workspace: world.pi }), "move")).removeWorkspace(
			{ workspace: home },
			ctx,
		);
	});

	assert.equal(await homeOf(world.owner), null);
});

it("knows whether agents can search, which takes a key or a SearXNG", async () => {
	const world = await started("web");

	await as(world, world.owner, async (ctx) => {
		const shelf = await ctx.get(Shelf, {});
		assert.equal(await shelf.canSearch({}, ctx), false);

		const { list } = await ctx.get(ThingsList, { workspace: world.pi, kind: WebKind.name, from: "here" });
		const [row] = (await until(list, ({ rows }) => rows.length > 0, within("Web", ctx))).rows;
		const at = { workspace: world.pi, thing: must(row && idOf(WebKind, row)) };

		await must(withTicks(await ctx.get(WebKind.contract, at), "edit")).setKey(
			{ provider: "brave", key: "made-up" },
			ctx,
		);

		assert.equal(await shelf.canSearch({}, ctx), true);
	});
});
