// Someone who runs a project on a Pi that isn't theirs: config folders, clones and lists of repos are the Pi's own
// machine, which takes Use on it.
import assert from "node:assert/strict";
import { mkdir, mkdtemp, readdir, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, it } from "node:test";
import { fileURLToPath } from "node:url";
import {
	admin,
	type Ctx,
	BACKGROUND_CONTEXT as context,
	type PiRoamPrincipal,
	Workspace,
	type WorkspaceId,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import { ThisDevice } from "@earendil-works/pi-roam/v1/environments";
import { makeWorkspace, OneThing, Things } from "@earendil-works/pi-roam/v1/server";
import { nearestDefaults } from "@earendil-works/pi-roam/v1/server/sessions";
import { owner, type PagePerson, person, type TestServer, testServer } from "@earendil-works/pi-roam/v1/testing";
import { ConfigKind, IndexKind, Profile, type ReposId, ReposKind, Workstream } from "../contract.ts";
import { PlacesStore } from "../src/store.ts";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const NOT_HERE = /not available to the caller here/;
const LOGIN_SHELL = process.env["SHELL"];
const SHOP = "github.com/acme/shop";
const LIB = "github.com/acme/lib";

type Client = Ctx<PiRoamPrincipal>;

let t: TestServer;
let ana: PagePerson;
let pi: WorkspaceId;
let team: WorkspaceId;
let folder: string;

const asServer = async <T>(work: (ctx: Client) => Promise<T>): Promise<T> => t.host.root(work, context);

const asAna = async <T>(work: (ctx: Client) => Promise<T>): Promise<T> =>
	(await t.client(ana, context)).root(work, context);

/** The owner takes This device away from Ana, whom her place would give it. */
const withoutThisDevice = async (): Promise<void> => {
	await asServer(async (ctx) => {
		const thing = (await ctx.get(OneThing, { kind: ThisDevice.name })).thing.value;
		const share = withTicks(await ctx.get(Workspace, { workspace: pi }), "share");
		await share?.setRole({ party: { kind: "person", person: ana.person }, role: "none", thing }, ctx);
	});
};

const make = async (kind: typeof Profile | typeof Workstream, input: object): Promise<WorkspaceId> =>
	asAna(async (ctx) => {
		const place = withTicks(await ctx.get(Workspace, { workspace: team }), "make");
		assert.ok(place);

		return (await place.makeWorkspace({ kind: kind.name, name: "Orders", input }, ctx)).workspace;
	});

const reposOf = async (workspace: WorkspaceId, ctx: Client) => {
	const { repos } = await asServer(async (root) => (await root.get(PlacesStore, {})).thingsAt({ workspace }, root));
	const held = withTicks(await ctx.get(ReposKind.contract, { workspace, thing: repos as ReposId }), "find");
	assert.ok(held);

	return held;
};

/** What `repos` was asked for. */
const calls = async (): Promise<readonly string[]> => readdir(join(folder, "calls"));

beforeEach(async () => {
	folder = await realpath(await mkdtemp(join(tmpdir(), "places-device-")));
	await mkdir(join(folder, "shop"));
	await mkdir(join(folder, "calls"));
	await mkdir(join(folder, "config"));
	await writeFile(join(folder, "config", "instructions.md"), "The owner's own notes.");
	const entry = (path: string): string => JSON.stringify({ path, fullPath: join(folder, "shop") });

	await writeFile(
		join(folder, "shell"),
		`#!/bin/sh
case "$2" in
  *list*) touch "${folder}/calls/list"; echo '[${entry(SHOP)}]' ;;
  *search*) touch "${folder}/calls/search"; echo '[{"identity":"github.com/owner/secret","description":"","local":false}]' ;;
  *) touch "${folder}/calls/clone"; echo '${entry(LIB)}' ;;
esac
`,
		{ mode: 0o755 },
	);

	process.env["SHELL"] = join(folder, "shell");
	t = await testServer({ plugins: [ROOT], bases: "installed" }, context);
	const { person: id } = await owner(t, context);

	[pi, team] = await asServer(async (ctx) => {
		const things = await ctx.get(Things, {});
		const root = await things.pi({}, ctx);
		const by = { kind: "person", person: id } as const;

		return [
			root,
			(await makeWorkspace(things, Profile, { workspace: root, name: "Team", input: {}, by }, ctx)).workspace,
		];
	});

	ana = await person(t, { name: "Ana", in: [team], role: admin }, context);
});

afterEach(async () => {
	process.env["SHELL"] = LOGIN_SHELL;
	await t.close(context);
	await rm(folder, { recursive: true, force: true });
});

it("gives someone with Use on This device its folders and repos", async () => {
	await make(Profile, { configFolder: join(folder, "config") });
	const orders = await make(Workstream, { repos: [SHOP] });

	await asAna(async (ctx) => {
		const repos = await reposOf(orders, ctx);
		assert.equal(await repos.clone({ repo: LIB }, ctx), join(folder, "shop"));
		assert.deepEqual(await repos.local({ query: "shop" }, ctx), [{ identity: SHOP, path: join(folder, "shop") }]);
	});

	const defaults = await asServer(async (ctx) => nearestDefaults(orders, ctx));
	assert.equal(defaults.location?.kind, "folder");
});

it("lets someone without it name repos, and reaches nothing on This device for them", async () => {
	await withoutThisDevice();
	const orders = await make(Workstream, { repos: [SHOP] });

	await asAna(async (ctx) => {
		const repos = await reposOf(orders, ctx);
		assert.equal(await repos.clone({ repo: LIB }, ctx), "");
		assert.equal(await repos.refer({ repo: "github.com/acme/docs", reason: "The API." }, ctx), "");
		assert.deepEqual(repos.repos.value, [SHOP, LIB]);
		assert.equal(repos.references.value.length, 1);
		assert.deepEqual(await repos.local({ query: "" }, ctx), []);
		await assert.rejects(repos.remote({ query: "secret" }, ctx), NOT_HERE);
	});

	const defaults = await asServer(async (ctx) => nearestDefaults(orders, ctx));
	assert.notEqual(defaults.location?.kind, "folder");
	assert.deepEqual(await calls(), []);
});

it("refuses someone without it a config folder of theirs", async () => {
	await withoutThisDevice();
	const configFolder = join(folder, "config");
	await assert.rejects(make(Profile, { configFolder }), NOT_HERE);
	await assert.rejects(make(Workstream, { configFolder }), NOT_HERE);

	await assert.rejects(
		asAna(async (ctx) => {
			const place = withTicks(await ctx.get(Workspace, { workspace: team }), "make");

			return place?.makeThing({ kind: ConfigKind.name, name: "Config", input: { folder: configFolder } }, ctx);
		}),
		NOT_HERE,
	);
});

it("refuses an import and an export to someone without it", async () => {
	const index = await asServer(async (ctx) => (await ctx.get(OneThing, { kind: IndexKind.name })).thing.value);
	await writeFile(join(folder, "config", "place.json"), JSON.stringify({ kind: "profile", name: "Mine" }));

	// An owner made Ana Editor of the whole Pi, but keeps its machine to themselves.
	await asServer(async (ctx) => {
		const share = withTicks(await ctx.get(Workspace, { workspace: pi }), "share");
		await share?.setRole({ party: { kind: "person", person: ana.person }, role: "editor" }, ctx);
	});

	await withoutThisDevice();

	await asAna(async (ctx) => {
		const held = withTicks(await ctx.get(IndexKind.contract, { workspace: pi, thing: index }), "files");
		assert.ok(held);
		await assert.rejects(held.importFolder({ folder: join(folder, "config"), parent: team }, ctx), NOT_HERE);
		await assert.rejects(held.exportPlace({ workspace: team, folder: join(folder, "out") }, ctx), NOT_HERE);
	});

	assert.deepEqual((await readdir(folder)).toSorted(), ["calls", "config", "shell", "shop"]);
});
