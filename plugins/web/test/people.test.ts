// Someone who runs a project on a Pi that isn't theirs: what of Web reaches the Pi's own machine needs Use on it.
import assert from "node:assert/strict";
import { mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, it } from "node:test";
import { fileURLToPath } from "node:url";
import {
	admin,
	type Ctx,
	BACKGROUND_CONTEXT as context,
	type PiRoamPrincipal,
	type ThingId,
	type WithTicks,
	Workspace,
	type WorkspaceId,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import { Project } from "@earendil-works/pi-roam/v1/coding";
import { ThisDevice } from "@earendil-works/pi-roam/v1/environments";
import { makeWorkspace, OneThing, Things } from "@earendil-works/pi-roam/v1/server";
import { ids, owner, type PagePerson, person, type TestServer, testServer } from "@earendil-works/pi-roam/v1/testing";
import { type Settings, WebKind } from "../contract.ts";

type Client = Ctx<PiRoamPrincipal>;
type Kept = WithTicks<typeof WebKind.contract, ["keep"]>;

const ROOT = fileURLToPath(new URL("../", import.meta.url));

const NOT_HERE = /not available to the caller here/;

let t: TestServer;
let ana: PagePerson;
let project: WorkspaceId;
let folder: string;

const asAna = async <T>(work: (ctx: Client) => Promise<T>): Promise<T> =>
	(await t.client(ana, context)).root(work, context);

/** The owner takes This device away from Ana, whom her project would give it. */
const withoutThisDevice = async (): Promise<void> => {
	await t.host.root(async (ctx) => {
		const workspace = await (await ctx.get(Things, {})).pi({}, ctx);
		const thing = (await ctx.get(OneThing, { kind: ThisDevice.name })).thing.value;
		const share = withTicks(await ctx.get(Workspace, { workspace }), "share");

		await share?.setRole({ party: { kind: "person", person: ana.person }, role: "none", thing }, ctx);
	}, context);
};

const settings = (privateAddresses: boolean): Settings => ({
	providers: [],
	reading: { offerBrowser: true, privateAddresses },
});

const makeWeb = async (input: { readonly settings?: Settings } = {}): Promise<ThingId> =>
	asAna(async (ctx) => {
		const make = withTicks(await ctx.get(Workspace, { workspace: project }), "make");
		assert.ok(make);

		return (await make.makeThing({ kind: WebKind.name, name: "Web", input }, ctx)).thing;
	});

const change = async (thing: ThingId, work: (web: Kept, ctx: Client) => Promise<unknown>): Promise<unknown> =>
	asAna(async (ctx) => {
		const web = withTicks(await ctx.get(WebKind.contract, { workspace: project, thing }), "keep");
		assert.ok(web);

		return work(web, ctx);
	});

beforeEach(async () => {
	folder = await mkdtemp(join(tmpdir(), "web-people-"));
	t = await testServer({ plugins: [ROOT], bases: "installed" }, context);
	const { person: id } = await owner(t, context);

	project = await t.host.root(async (ctx) => {
		const things = await ctx.get(Things, {});
		const by = { kind: "person", person: id } as const;
		const at = { workspace: await things.pi({}, ctx), name: "Shop", input: { folder: ids.folder(folder) }, by };

		return (await makeWorkspace(things, Project, at, ctx)).workspace;
	}, context);

	ana = await person(t, { name: "Ana", in: [project], role: admin }, context);
});

afterEach(async () => {
	await t.close(context);
	await rm(folder, { recursive: true, force: true });
});

it("lets someone with Use on This device keep the settings in a file and read private addresses, and nobody else", async () => {
	const path = join(folder, "web.json");
	const first = await makeWeb();

	await change(first, async (held, ctx) => {
		await held.keepIn({ path }, ctx);
		await held.setReading({ reading: settings(true).reading }, ctx);
	});

	assert.match(await readFile(path, "utf8"), /"privateAddresses": true/);

	await asAna(async (ctx) => {
		const move = withTicks(await ctx.get(Workspace, { workspace: project }), "move");
		assert.ok(move);
		await move.removeThing({ thing: first }, ctx);
	});

	await withoutThisDevice();
	await assert.rejects(makeWeb({ settings: settings(true) }), NOT_HERE);

	await change(await makeWeb(), async (held, ctx) => {
		await assert.rejects(held.keepIn({ path }, ctx), NOT_HERE);
		await assert.rejects(held.keepIn({ path: join(folder, "new.json") }, ctx), NOT_HERE);
		await assert.rejects(held.setReading({ reading: settings(true).reading }, ctx), NOT_HERE);

		await held.setReading({ reading: { offerBrowser: false, privateAddresses: false } }, ctx);
		assert.deepEqual(held.settings.value.reading, { offerBrowser: false, privateAddresses: false });
		assert.equal(held.file.value.path, "");
	});

	assert.deepEqual(await readdir(folder), ["web.json"]);
});
