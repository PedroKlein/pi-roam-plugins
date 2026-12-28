// Sessions that Participants start: only where an Admin lets them, only in the sandbox of the session defaults, and as
// Participants.
import assert from "node:assert/strict";
import { mkdir, mkdtemp, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, it } from "node:test";
import { fileURLToPath } from "node:url";
import {
	admin,
	type Ctx,
	callerKeyOf,
	BACKGROUND_CONTEXT as context,
	editor,
	idOf,
	type PiRoamPrincipal,
	participant,
	ThingsList,
	until,
	viewer,
	Workspace,
	type WorkspaceId,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import { type MachineId, ThisDevice } from "@earendil-works/pi-roam/v1/environments";
import { Files } from "@earendil-works/pi-roam/v1/files";
import { makeThing, makeWorkspace, OneThing, Things } from "@earendil-works/pi-roam/v1/server";
import { AgentKind, type LocationChoice, SessionDefaultsKind } from "@earendil-works/pi-roam/v1/sessions";
import {
	owner,
	type PagePerson,
	person,
	TEST_MODEL_PROVIDER,
	type TestServer,
	testModelProvider,
	testServer,
} from "@earendil-works/pi-roam/v1/testing";
import { Sandbox } from "../../../testing/sandboxes/contract.ts";
import { IndexKind, Profile, Workstream } from "../contract.ts";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const SANDBOXES = fileURLToPath(new URL("../../../testing/sandboxes/", import.meta.url));
const LOGIN_SHELL = process.env["SHELL"];
const API = "github.com/acme/orders-api";
const ONLY_EDITORS = /Only Editors can start sessions here/;
const NO_SANDBOX = /don't start in a sandbox/;

type Client = Ctx<PiRoamPrincipal>;

let t: TestServer;
let boss: PagePerson;
let ana: PagePerson;
let pi: WorkspaceId;
let work: WorkspaceId;
let shop: WorkspaceId;
let device: MachineId;
let sandbox: MachineId;
let folder: string;

const asServer = async <T>(run: (ctx: Client) => Promise<T>): Promise<T> => t.host.root(run, context);

const as = async <T>(who: PagePerson, run: (ctx: Client) => Promise<T>): Promise<T> =>
	(await t.client(who, context)).root(run, context);

const indexAt = async (workspace: WorkspaceId, ctx: Client) => {
	const { list } = await ctx.get(ThingsList, { workspace, kind: IndexKind.name, from: "" });
	const { rows } = await until(list, (all) => all.rows.length > 0, ctx);
	const thing = rows.map((row) => idOf(IndexKind, row)).find((id) => id !== undefined);
	assert.ok(thing);

	return ctx.get(IndexKind.contract, { workspace, thing });
};

const start = async (who: PagePerson, workspace = shop, repos: string[] = []): Promise<WorkspaceId> =>
	as(who, async (ctx) => {
		const index = withTicks(await indexAt(workspace, ctx), "start");
		assert.ok(index, "no right to start");

		return (await index.startSession({ repos }, ctx)).session as string as WorkspaceId;
	});

const letParticipants = async (who: PagePerson, workspace: WorkspaceId, on = true): Promise<void> => {
	await as(who, async (ctx) => {
		const index = withTicks(await indexAt(workspace, ctx), "start");
		assert.ok(index, "no right to say who starts");
		await index.letParticipants({ on }, ctx);
	});
};

const rulesFor = async (who: PagePerson, workspace: WorkspaceId) =>
	as(who, async (ctx) => {
		const index = withTicks(await indexAt(workspace, ctx), "read");
		assert.ok(index);

		return index.startRules({}, ctx);
	});

/** Changes the session defaults of `workspace`, made there if it has none of its own. */
const defaultsAt = async (workspace: WorkspaceId, location: LocationChoice): Promise<void> => {
	await as(boss, async (ctx) => {
		const { list } = await ctx.get(ThingsList, { workspace, kind: SessionDefaultsKind.name, from: "" });
		const { rows } = await until(list, () => true, ctx);
		const own = rows.find(({ from }) => from === null);
		const thing = own === undefined ? undefined : idOf(SessionDefaultsKind, own);

		if (thing === undefined) {
			const by = { kind: "person", person: boss.person } as const;
			const defaults = { model: null, location, shared: true, opensWith: null };
			const at = { workspace, name: "Session defaults", input: { defaults }, by };
			await asServer(async (root) => makeThing(await root.get(Things, {}), SessionDefaultsKind, at, root));
		} else {
			const held = withTicks(await ctx.get(SessionDefaultsKind.contract, { workspace, thing }), "edit");
			assert.ok(held);
			await held.setFields({ location }, ctx);
		}
	});
};

/** A workstream in Work with no repos, so it has no session defaults of its own. */
const makeDocs = async (): Promise<WorkspaceId> =>
	asServer(async (ctx) => {
		const by = { kind: "person", person: boss.person } as const;
		const at = { workspace: work, name: "Docs", input: { repos: [] }, by };

		return (await makeWorkspace(await ctx.get(Things, {}), Workstream, at, ctx)).workspace;
	});

const locationOf = async (session: WorkspaceId) =>
	asServer(async (ctx) => {
		const things = await ctx.get(ThingsList, { workspace: session, kind: AgentKind.name, from: "" });
		const { rows } = await until(things.list, (list) => list.rows.length > 0, ctx);
		const thing = rows.map((row) => idOf(AgentKind, row)).find((id) => id !== undefined);
		assert.ok(thing);
		const agent = await ctx.get(AgentKind.contract, { workspace: session, thing });

		return (await until(agent.location, (at) => at !== null, ctx)) ?? assert.fail();
	});

const ticksOn = async (who: PagePerson, workspace: WorkspaceId, thing: MachineId): Promise<readonly string[]> =>
	asServer(async (ctx) => {
		const callerKey = callerKeyOf({ kind: "person", person: who.person });

		return (await (await ctx.get(Things, {})).answerOf({ workspace, thing, callerKey }, ctx))?.ticks ?? [];
	});

const someone = async (
	name: string,
	role: typeof admin | typeof editor | typeof participant | typeof viewer,
	workspace = shop,
): Promise<PagePerson> => person(t, { name, in: [workspace], role }, context);

beforeEach(async () => {
	folder = await realpath(await mkdtemp(join(tmpdir(), "places-participants-")));
	await mkdir(join(folder, "orders-api"));

	const rows = JSON.stringify([
		{ path: API, fullPath: join(folder, "orders-api") },
		{ path: "github.com/boss/diary", fullPath: folder },
	]);

	await writeFile(join(folder, "shell"), `#!/bin/sh\necho '${rows}'\n`, { mode: 0o755 });
	process.env["SHELL"] = join(folder, "shell");
	t = await testServer({ plugins: [ROOT, SANDBOXES, TEST_MODEL_PROVIDER], bases: "installed" }, context);
	boss = await owner(t, context);
	const by = { kind: "person", person: boss.person } as const;

	await asServer(async (ctx) => {
		const things = await ctx.get(Things, {});
		pi = await things.pi({}, ctx);
		work = (await makeWorkspace(things, Profile, { workspace: pi, name: "Work", input: {}, by }, ctx)).workspace;
		const own = { workspace: work, name: "Shop", input: { repos: ["github.com/acme/shop", API] }, by };
		shop = (await makeWorkspace(things, Workstream, own, ctx)).workspace;
		const made = await makeThing(things, Sandbox, { workspace: pi, name: "Team sandbox", input: {}, by }, ctx);
		sandbox = made.thing as string as MachineId;
		device = (await ctx.get(OneThing, { kind: ThisDevice.name })).thing.value as string as MachineId;
	});

	await testModelProvider(t, { workspace: pi, by: boss, script: [] }, context);
	ana = await someone("Ana", participant);
});

afterEach(async () => {
	process.env["SHELL"] = LOGIN_SHELL;
	await t.close(context);
	await rm(folder, { recursive: true, force: true });
});

it("starts none until an Admin lets Participants, and none after they no longer do", async () => {
	await defaultsAt(shop, { kind: "scratch", machine: sandbox });
	await assert.rejects(start(ana), ONLY_EDITORS);
	await letParticipants(boss, shop);
	assert.deepEqual(await rulesFor(ana, shop), { participants: true, above: false, from: "", sandbox: "Team sandbox" });
	await start(ana);
	await letParticipants(boss, shop, false);
	await assert.rejects(start(ana), ONLY_EDITORS);
});

it("holds for the workstreams in the place where it is said", async () => {
	const docs = await makeDocs();
	const bea = await someone("Bea", participant, docs);
	await defaultsAt(work, { kind: "scratch", machine: sandbox });
	await letParticipants(boss, work);
	const rules = { participants: true, above: true, from: "Work", sandbox: "Team sandbox" };
	assert.deepEqual(await rulesFor(boss, docs), rules);
	assert.deepEqual(await rulesFor(bea, docs), { ...rules, from: "" });
	await start(bea, docs);
});

it("starts in the sandbox, and leaves the person a Participant without a machine", async () => {
	await defaultsAt(shop, { kind: "scratch", machine: sandbox });
	await letParticipants(boss, shop);
	const session = await start(ana);
	const location = await locationOf(session);
	assert.equal(location.machine, sandbox);
	assert.deepEqual(await ticksOn(ana, session, device).then((all) => all.includes("use")), false);
	assert.deepEqual(await ticksOn(ana, session, sandbox).then((all) => all.includes("use")), false);

	await as(ana, async (ctx) => {
		const held = await ctx.get(Workspace, { workspace: session });
		assert.equal(withTicks(held, "share"), undefined);
		const files = await ctx.get(Files, { workspace: session, machine: sandbox });
		assert.equal((await until(files.access, () => true, ctx)).kind, "read");
	});
});

it("starts in the repo that is named, but only one of the workstream's", async () => {
	await defaultsAt(shop, { kind: "scratch", machine: sandbox });
	await letParticipants(boss, shop);
	const named = await start(ana, shop, ["github.com/acme/shop", API]);
	assert.deepEqual(await locationOf(named), { machine: sandbox, folder: join(folder, "orders-api") });
	const other = await start(ana, shop, ["github.com/boss/diary"]);
	assert.notEqual((await locationOf(other)).folder, folder);
});

it("never starts on This device", async () => {
	await letParticipants(boss, shop);
	assert.equal((await rulesFor(ana, shop)).sandbox, "");
	await assert.rejects(start(ana), NO_SANDBOX);
	await defaultsAt(shop, { kind: "scratch", machine: device });
	await assert.rejects(start(ana), NO_SANDBOX);
	await defaultsAt(shop, { kind: "folder", location: { machine: device, folder } } as LocationChoice);
	await assert.rejects(start(ana), NO_SANDBOX);
});

it("doesn't start on This device once the sandbox is gone", async () => {
	await defaultsAt(shop, { kind: "scratch", machine: sandbox });
	await letParticipants(boss, shop);

	await as(boss, async (ctx) => {
		const at = withTicks(await ctx.get(Workspace, { workspace: pi }), "move");
		assert.ok(at);
		await at.removeThing({ thing: sandbox }, ctx);
	});

	await assert.rejects(start(ana), NO_SANDBOX);
});

it("lets only an Admin say who starts, and no Viewer start", async () => {
	await defaultsAt(shop, { kind: "scratch", machine: sandbox });
	const [ed, vi, ad] = await Promise.all([someone("Ed", editor), someone("Vi", viewer), someone("Ad", admin)]);
	await assert.rejects(letParticipants(ana, shop));
	await assert.rejects(letParticipants(ed, shop));
	await letParticipants(ad, shop);
	await assert.rejects(start(vi));
	await start(ana);
});

it("starts only in a workstream, not in a profile or a session", async () => {
	await defaultsAt(work, { kind: "scratch", machine: sandbox });
	await defaultsAt(shop, { kind: "scratch", machine: sandbox });
	await letParticipants(boss, work);
	const session = await start(ana);
	await assert.rejects(start(ana, session), ONLY_EDITORS);
	const pat = await someone("Pat", participant, work);
	await assert.rejects(start(pat, work), ONLY_EDITORS);
});
