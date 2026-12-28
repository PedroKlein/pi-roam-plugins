import assert from "node:assert/strict";
import { mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { it, type TestContext } from "node:test";
import {
	type Ctx,
	BACKGROUND_CONTEXT as context,
	type PiRoamPrincipal,
	Workspace,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import { ThisDevice } from "@earendil-works/pi-roam/v1/environments";
import { OneThing, Things } from "@earendil-works/pi-roam/v1/server";
import { person } from "@earendil-works/pi-roam/v1/testing";
import { type GatewayId, GatewayKind } from "../contract.ts";
import { HEAVY, must, type World, world } from "./world.ts";

const NOT_HERE = /not available to the caller here/;

/** An Editor of the project with a gateway of their own, on a Pi whose owner can keep them off This device. */
async function editor(t: TestContext) {
	const folder = await mkdtemp(join(tmpdir(), "gateway-people-"));
	t.after(async () => rm(folder, { recursive: true, force: true }));
	const w = await world(t);
	const ann = await person(w.server, { name: "Ann" }, context);
	const party = { kind: "person", person: ann.person } as const;

	await w.asOwner(async (ctx) => {
		const share = must(withTicks(await ctx.get(Workspace, { workspace: w.home }), "share"));
		await share.setRole({ party, role: "editor" }, ctx);
	});

	const asAnn = async <T>(work: (ctx: Ctx<PiRoamPrincipal>) => Promise<T>): Promise<T> =>
		(await w.server.client(ann, context)).root(work, context);

	const gateway = await asAnn(async (ctx) => {
		const make = must(withTicks(await ctx.get(Workspace, { workspace: w.home }), "make"));

		return (await make.makeThing({ kind: GatewayKind.name, name: "Ann's", input: {} }, ctx)).thing as GatewayId;
	});

	const change = async (work: (ref: Configurable, ctx: Ctx<PiRoamPrincipal>) => Promise<unknown>): Promise<void> => {
		await asAnn(async (ctx) => work(await configurable(w, gateway, ctx), ctx));
	};

	const withoutThisDevice = async (): Promise<void> => {
		await w.server.host.root(async (ctx) => {
			const workspace = await (await ctx.get(Things, {})).pi({}, ctx);
			const thing = (await ctx.get(OneThing, { kind: ThisDevice.name })).thing.value;
			const share = must(withTicks(await ctx.get(Workspace, { workspace }), "share"));
			await share.setRole({ party, role: "none", thing }, ctx);
		}, context);
	};

	return { folder, change, withoutThisDevice };
}

type Configurable = Awaited<ReturnType<typeof configurable>>;

async function configurable(w: World, gateway: GatewayId, ctx: Ctx<PiRoamPrincipal>) {
	const ref = await ctx.get(GatewayKind.contract, { workspace: w.home, thing: gateway });

	return must(withTicks(ref, "keep", "configure"));
}

it("asks for This device to choose the settings file, and for nothing else", async (t) => {
	const { folder, change, withoutThisDevice } = await editor(t);
	await withoutThisDevice();
	const theirs = join(folder, "theirs.json");
	await writeFile(theirs, JSON.stringify({ order: ["first"], aliases: {} }));

	await change(async (ref, ctx) => {
		await assert.rejects(ref.keepIn({ path: theirs }, ctx), NOT_HERE);
		await assert.rejects(ref.keepIn({ path: join(folder, "new.json") }, ctx), NOT_HERE);
		await ref.addAlias({ alias: HEAVY }, ctx);

		assert.equal(ref.file.value.path, "");
		assert.deepEqual(ref.setup.value.providers, []);
	});

	assert.deepEqual(await readdir(folder), ["theirs.json"]);
});

it("asks for This device for a change that is written to the file", async (t) => {
	const { folder, change, withoutThisDevice } = await editor(t);
	const path = join(folder, "gateway.json");

	await change(async (ref, ctx) => {
		await ref.keepIn({ path }, ctx);
		await ref.addAlias({ alias: HEAVY }, ctx);
	});

	const kept = await readFile(path, "utf8");
	assert.match(kept, /heavy-1/);
	await withoutThisDevice();

	await change(async (ref, ctx) => {
		await assert.rejects(ref.removeAlias({ alias: HEAVY }, ctx), NOT_HERE);
		await ref.pin({ provider: null }, ctx);
		assert.equal(await readFile(path, "utf8"), kept);

		await ref.keepIn({ path: "" }, ctx);
		await ref.removeAlias({ alias: HEAVY }, ctx);
	});

	assert.equal(await readFile(path, "utf8"), kept);
});
