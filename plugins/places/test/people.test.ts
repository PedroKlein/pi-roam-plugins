// A workstream shared by several people: what each may do with its repos, and a memory they and agents change at once.
import assert from "node:assert/strict";
import { afterEach, beforeEach, it } from "node:test";
import { fileURLToPath } from "node:url";
import {
	type Ctx,
	BACKGROUND_CONTEXT as context,
	editor,
	type PiRoamPrincipal,
	participant,
	type Reference,
	type WorkspaceId,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import { makeWorkspace, Things } from "@earendil-works/pi-roam/v1/server";
import { owner, person, type TestServer, testServer } from "@earendil-works/pi-roam/v1/testing";
import type { MemoryId, ReposId } from "../contract.ts";
import { MemoryKind, ReposKind, Workstream } from "../contract.ts";
import { PlacesStore } from "../src/store.ts";

const ROOT = fileURLToPath(new URL("../", import.meta.url));

type Person = Awaited<ReturnType<typeof person>>;

let t: TestServer;
let workspace: WorkspaceId;
let memory: MemoryId;
let repos: ReposId;

beforeEach(async () => {
	t = await testServer({ plugins: [ROOT], bases: "installed" }, context);
	const { person: id } = await owner(t, context);

	workspace = await t.host.root(async (ctx) => {
		const things = await ctx.get(Things, {});
		const by = { kind: "person", person: id } as const;
		const input = { workspace: await things.pi({}, ctx), name: "Shop", input: {}, by };

		return (await makeWorkspace(things, Workstream, input, ctx)).workspace;
	}, context);

	const at = await stored(async (store, ctx) => store.thingsAt({ workspace }, ctx));
	memory = at.memory as MemoryId;
	repos = at.repos as ReposId;
});

afterEach(async () => t.close(context));

it("lets Participants change connections, and only Editors change the repos, search this machine and clone", async () => {
	const may = async (who: Person): Promise<{ edit: boolean; find: boolean }> =>
		as(who, async (ctx) => {
			const held = await ctx.get(ReposKind.contract, { workspace, thing: repos });

			return { edit: withTicks(held, "edit") !== undefined, find: withTicks(held, "find") !== undefined };
		});

	const ana = await person(t, { name: "Ana", in: [workspace], role: editor }, context);
	const ben = await person(t, { name: "Ben", in: [workspace], role: participant }, context);

	assert.deepEqual(await may(ana), { edit: true, find: true });
	assert.deepEqual(await may(ben), { edit: true, find: false });
});

it("keeps what others wrote since the text a rewrite was made from", async () => {
	const ana = await person(t, { name: "Ana", in: [workspace], role: participant }, context);
	const ben = await person(t, { name: "Ben", in: [workspace], role: participant }, context);
	const start = "# Shop\n\nCart is in api.\n";

	// As the version before the shared text left it.
	await stored(async (store, ctx) => store.setMemory({ thing: memory, text: start }, ctx));

	await rewrite(ana, `${start}Ana: prices are in cents.\n`, start);
	await rewrite(ben, start.replace("# Shop", "# Shop, by Ben"), start);

	const [row] = await stored(async (store, ctx) => store.all({}, ctx));
	assert.equal(row?.memory, "# Shop, by Ben\n\nCart is in api.\nAna: prices are in cents.\n");
	assert.deepEqual(t.errors, []);
});

async function rewrite(who: Person, text: string, base: string): Promise<void> {
	await as(who, async (ctx) => {
		const edit = withTicks(await ctx.get(MemoryKind.contract, { workspace, thing: memory }), "edit");
		assert.ok(edit);
		await edit.set({ text, base }, ctx);
	});
}

async function as<T>(who: Person, fn: (ctx: Ctx<PiRoamPrincipal>) => Promise<T>): Promise<T> {
	return (await t.client(who, context)).root(fn, context);
}

async function stored<T>(
	fn: (store: Reference<typeof PlacesStore>, ctx: Ctx<PiRoamPrincipal>) => Promise<T>,
): Promise<T> {
	return t.host.root(async (ctx) => fn(await ctx.get(PlacesStore, {}), ctx), context);
}
