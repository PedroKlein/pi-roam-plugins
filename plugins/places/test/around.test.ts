// Workstreams that know of each other: the ones a workstream sits in, the ones inside it, and the ones it references
// (in place.json, or with the agents' reference tool), as the index answers them and as an agent reads them.
import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import {
	type Ctx,
	BACKGROUND_CONTEXT as context,
	type PiRoamPrincipal,
	type Reference,
	Workspace,
	type WorkspaceId,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import { Project } from "@earendil-works/pi-roam/v1/coding";
import { makeThing, makeWorkspace, OneThing, Things } from "@earendil-works/pi-roam/v1/server";
import { ids, TEST_MODEL_PROVIDER, type TestServer, testHarness, testServer } from "@earendil-works/pi-roam/v1/testing";
import { fauxAssistantMessage, fauxText, fauxToolCall } from "@earendil-works/pi-roam/v1/worker";
import { type IndexId, IndexKind, Profile, type ReposId, ReposKind, Workstream } from "../contract.ts";
import { placesPlugin } from "../plugin.ts";
import { exportPlace, type Imported, importFolder } from "../src/files.ts";
import { PlacesStore } from "../src/store.ts";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const BY = { kind: "plugin", plugin: placesPlugin.name } as const;

const TICKETS = { url: "https://tickets.example.com/projects/CMK", name: "CMK tickets", reason: "what is planned" };

const DASHBOARD = {
	url: "https://dash.example.com/kms",
	name: "Key dashboard",
	reason: "",
	repo: "github.example.com/strat/kms-lite",
};

let t: TestServer;
let folder: string;

beforeEach(async () => {
	t = await testServer({ plugins: [ROOT, TEST_MODEL_PROVIDER], bases: "installed" }, context);
	folder = await mkdtemp(join(tmpdir(), "places-around-"));
});

afterEach(async () => {
	try {
		await t.close(context);
	} finally {
		await rm(folder, { recursive: true, force: true });
	}
});

async function withDeps<T>(
	fn: (
		deps: { things: Reference<typeof Things>; store: Reference<typeof PlacesStore>; pi: WorkspaceId },
		ctx: Ctx<PiRoamPrincipal>,
	) => Promise<T>,
): Promise<T> {
	return t.host.root(async (ctx) => {
		const store = await ctx.get(PlacesStore, {});
		const things = await ctx.get(Things, {});

		try {
			return await fn({ things, store, pi: await things.pi({}, ctx) }, ctx);
		} finally {
			store.release();
			things.release();
		}
	}, context);
}

async function place(dir: string, json: Record<string, unknown>): Promise<string> {
	await mkdir(dir, { recursive: true });
	await writeFile(join(dir, "place.json"), JSON.stringify(json));

	return dir;
}

/**
 * Work (a profile) holding cmk (a workstream) with kms inside it, and infra next to cmk. kms references infra, which
 * comes later in the folder, and a workstream that doesn't exist.
 */
async function writeTree(): Promise<string> {
	const work = await place(join(folder, "work"), { id: "work", kind: "profile", name: "Work" });

	await place(join(work, "cmk"), {
		id: "work.cmk",
		kind: "workstream",
		name: "CMK",
		repos: ["github.example.com/strat/kms-workflows"],
		references: [{ repo: "github.example.com/cmk/docs", reason: "the docs" }, TICKETS, DASHBOARD],
		connections: [
			{
				from: "github.example.com/strat/kms-workflows",
				kind: "shared-lib",
				to: "github.example.com/strat/kms-lite",
			},
		],
	});

	await place(join(work, "cmk", "kms"), {
		id: "work.cmk.kms",
		kind: "workstream",
		name: "KMS",
		repos: ["github.example.com/strat/kms-lite"],
		workstreams: [
			{ id: "work.infra", reason: "the infra it runs on" },
			{ id: "work.nothing", reason: "" },
		],
	});

	await place(join(work, "infra"), {
		id: "work.infra",
		kind: "workstream",
		name: "Infra",
		repos: ["github.example.com/strat/cmk-infra"],
		connections: [
			{
				from: "github.example.com/strat/cmk-infra",
				kind: "deploys-to",
				to: "github.example.com/strat/kms-lite",
				note: "its charts",
			},
		],
	});

	await place(join(work, "docs"), {
		id: "work.docs",
		kind: "workstream",
		name: "Docs",
		repos: ["github.example.com/strat/handbook"],
		workstreams: [{ id: "work.cmk", reason: "what it documents" }],
	});

	return work;
}

async function importIt(work: string): Promise<Imported> {
	return withDeps(async ({ things, store, pi }, ctx) =>
		importFolder({ folder: work, parent: pi }, { things, store }, ctx),
	);
}

async function idOf(fileId: string): Promise<string> {
	return withDeps(async ({ store }, ctx) => store.byFileId({ fileId }, ctx));
}

async function around(workstream: string) {
	return withDeps(async ({ pi, store }, ctx) => {
		const { repos } = await store.thingsAt({ workspace: workstream }, ctx);
		const index = (await ctx.get(OneThing, { kind: IndexKind.name })).thing.value as IndexId;
		const read = withTicks(await ctx.get(IndexKind.contract, { workspace: pi, thing: index }), "read");
		assert.ok(read);

		return read.around({ repos }, ctx);
	});
}

const brief = (list: readonly { name: string; repos: string[]; reason: string }[]) =>
	list.map(({ name, repos, reason }) => ({ name, repos, reason }));

describe("a workstream's neighbours", () => {
	it("are the workstreams it sits in, those inside it and those its place.json references", async () => {
		const report = await importIt(await writeTree());

		assert.deepEqual(report.problems, [
			'Work → CMK → KMS: no other workstream has the place.json id "work.nothing" (left out)',
		]);

		const kms = await around(await idOf("work.cmk.kms"));

		assert.deepEqual(brief(kms.outer), [
			{ name: "CMK", repos: ["github.example.com/strat/kms-workflows"], reason: "" },
		]);

		const [cmkAbove] = kms.outer;
		assert.ok(cmkAbove);
		assert.deepEqual(cmkAbove.references, [{ repo: "github.example.com/cmk/docs", reason: "the docs" }]);
		assert.equal(cmkAbove.connections.length, 1);
		assert.deepEqual(kms.inner, []);

		assert.deepEqual(brief(kms.referenced), [
			{ name: "Infra", repos: ["github.example.com/strat/cmk-infra"], reason: "the infra it runs on" },
		]);

		const cmk = await around(await idOf("work.cmk"));

		assert.deepEqual(cmk.outer, []);
		assert.deepEqual(brief(cmk.inner), [{ name: "KMS", repos: ["github.example.com/strat/kms-lite"], reason: "" }]);
		assert.deepEqual(cmk.referenced, []);
	});

	it("are also those whose repos connect with its own, and those that reference it", async () => {
		await importIt(await writeTree());

		const infra = await around(await idOf("work.infra"));

		assert.deepEqual(
			infra.connected.map(({ name, reason, connections }) => ({ name, reason, connections })),
			[
				{
					name: "KMS",
					reason: "the infra it runs on",
					connections: [
						{
							from: "github.example.com/strat/cmk-infra",
							kind: "deploys-to",
							to: "github.example.com/strat/kms-lite",
							note: "its charts",
						},
					],
				},
			],
		);

		const cmk = await around(await idOf("work.cmk"));

		assert.deepEqual(brief(cmk.connected), [
			{ name: "Docs", repos: ["github.example.com/strat/handbook"], reason: "what it documents" },
		]);

		// Already told as the workstream it sits in and the one it references.
		assert.deepEqual((await around(await idOf("work.cmk.kms"))).connected, []);
	});

	it("are written back by an export, by their place.json ids", async () => {
		const report = await importIt(await writeTree());
		const out = join(folder, "out");

		await withDeps(async ({ store }, ctx) =>
			exportPlace({ workspace: report.workspace, folder: out, memory: false }, store, ctx),
		);

		const kms = JSON.parse(await readFile(join(out, "work", "cmk", "kms", "place.json"), "utf8")) as Record<
			string,
			unknown
		>;

		assert.deepEqual(kms["workstreams"], [{ id: "work.infra", reason: "the infra it runs on" }]);

		const cmk = JSON.parse(await readFile(join(out, "work", "cmk", "place.json"), "utf8")) as Record<string, unknown>;

		assert.deepEqual(cmk["references"], [
			{ repo: "github.example.com/cmk/docs", reason: "the docs" },
			TICKETS,
			DASHBOARD,
		]);
	});
});

describe("an agent", () => {
	it("reads in the prompt which workstreams connect with its own, and by what", async () => {
		await importIt(await writeTree());
		const h = await testHarness(t, { plugins: [ROOT] }, context);

		try {
			const infra = (await idOf("work.infra")) as WorkspaceId;

			const repos = await withDeps(async ({ store, pi }, ctx) => {
				const root = withTicks(await ctx.get(Workspace, { workspace: pi }), "move");
				assert.ok(root);
				await root.moveWorkspace({ workspace: h.workspace, to: infra }, ctx);

				return (await store.thingsAt({ workspace: infra }, ctx)).repos;
			});

			await h.held(repos as ReposId, () => true, context);
			h.respond([fauxAssistantMessage([fauxText("ok")])]);
			assert.equal((await h.ask("Hi.", context)).status, "done");

			const section = h.sections().get("pedroklein-places-repos") ?? "";
			const [, connected = ""] = section.split("# Workstreams connected with this one");

			assert.match(connected, /## KMS \(.+\): references this one, the infra it runs on/);
			assert.match(connected, /- \S+\/cmk-infra deploys-to \S+\/kms-lite: its charts/);
			assert.deepEqual(h.errors, []);
		} finally {
			await h.close(context);
		}
	});

	it("reads in the prompt the pages of the workstream its own sits in, and one it references itself", async () => {
		await importIt(await writeTree());
		const h = await testHarness(t, { plugins: [ROOT] }, context);

		try {
			const kms = (await idOf("work.cmk.kms")) as WorkspaceId;

			const repos = await withDeps(async ({ store, pi }, ctx) => {
				const root = withTicks(await ctx.get(Workspace, { workspace: pi }), "move");
				assert.ok(root);
				await root.moveWorkspace({ workspace: h.workspace, to: kms }, ctx);

				return (await store.thingsAt({ workspace: kms }, ctx)).repos;
			});

			await h.held(repos as ReposId, () => true, context);

			const call = (code: string) =>
				fauxAssistantMessage([fauxToolCall("codemode", { code })], { stopReason: "toolUse" });

			h.respond([
				call(
					`return await tools.pedroklein__places__tools__reference({ url: "https://wiki.example.com/keys", name: "Key rotation", reason: "the steps" });`,
				),
				fauxAssistantMessage([fauxText("Referenced.")]),
				fauxAssistantMessage([fauxText("ok")]),
				call(
					`return await tools.pedroklein__places__tools__reference({ url: "https://wiki.example.com/keys", name: "Rotating keys", reason: "", repo: "https://github.example.com/strat/kms-lite.git" });`,
				),
				fauxAssistantMessage([fauxText("Updated.")]),
				fauxAssistantMessage([fauxText("ok")]),
				call(
					`return await tools.pedroklein__places__tools__unreference({ url: "https://wiki.example.com/keys" });`,
				),
				fauxAssistantMessage([fauxText("Removed.")]),
				fauxAssistantMessage([fauxText("ok")]),
			]);

			assert.equal((await h.ask("Reference the wiki page.", context)).status, "done");
			assert.equal(h.results()[0]?.isError, false, h.results()[0]?.text);
			assert.equal((await h.ask("Hi.", context)).status, "done");

			const section = h.sections().get("pedroklein-places-repos") ?? "";
			const [own = "", above = ""] = section.split("# Workstreams around this one");

			assert.ok(own.includes("- Key rotation: https://wiki.example.com/keys (the steps)"), section);
			assert.ok(above.includes(`- ${TICKETS.name}: ${TICKETS.url} (${TICKETS.reason})`), section);
			assert.ok(above.includes(`- ${DASHBOARD.name}, about ${DASHBOARD.repo}: ${DASHBOARD.url}\n`), section);

			assert.equal((await h.ask("It is about kms-lite.", context)).status, "done");
			assert.equal((await h.ask("Hi.", context)).status, "done");

			const updated = h.sections().get("pedroklein-places-repos") ?? "";
			const line = "- Rotating keys, about github.example.com/strat/kms-lite: https://wiki.example.com/keys\n";
			assert.ok(updated.includes(line), updated);
			assert.doesNotMatch(updated, /Key rotation/);

			assert.equal((await h.ask("Remove it.", context)).status, "done");
			assert.equal((await h.ask("Hi.", context)).status, "done");
			assert.doesNotMatch(h.sections().get("pedroklein-places-repos") ?? "", /Rotating keys/);
			assert.deepEqual(h.errors, []);
		} finally {
			await h.close(context);
		}
	});

	it("references another workstream and then reads its repos in the prompt", async () => {
		const h = await testHarness(t, { plugins: [ROOT] }, context);

		try {
			const shop = await withDeps(async ({ things, pi }, ctx) => {
				const input = { repos: ["github.example.com/o/shop"] };

				return (await makeWorkspace(things, Workstream, { workspace: pi, name: "Shop", input, by: BY }, ctx))
					.workspace;
			});

			// Above the session, as a workstream's Repos are: the session holds it from its own place.
			const repos = await withDeps(async ({ things, pi }, ctx) => {
				const input = { repos: ["github.example.com/o/cart"] };

				return (await makeThing(things, ReposKind, { workspace: pi, name: "Repos", input, by: BY }, ctx)).thing;
			});

			await h.held(repos, () => true, context);

			h.respond([
				fauxAssistantMessage(
					[
						fauxToolCall("codemode", {
							code: `return await tools.pedroklein__places__tools__reference({ workstream: "${shop}", reason: "orders come from it" });`,
						}),
					],
					{ stopReason: "toolUse" },
				),
				fauxAssistantMessage([fauxText("Referenced.")]),
				fauxAssistantMessage([fauxText("ok")]),
			]);

			assert.equal((await h.ask("Reference Shop.", context)).status, "done");
			assert.equal(h.results()[0]?.isError, false, h.results()[0]?.text);
			assert.equal((await h.ask("Hi.", context)).status, "done");

			const section = h.sections().get("pedroklein-places-repos") ?? "";

			assert.match(section, /# Workstreams around this one/);
			assert.ok(section.includes(`## Shop (${shop}): referenced, orders come from it`), section);
			assert.match(section, /- github\.example\.com\/o\/shop: /);
			assert.deepEqual(h.errors, []);
		} finally {
			await h.close(context);
		}
	});

	it("searches every workstream outside Private places, not only those its session sits in", async () => {
		const h = await testHarness(t, { plugins: [ROOT] }, context);

		try {
			await withDeps(async ({ things, pi }, ctx) => {
				const make = async (workspace: WorkspaceId, name: string, repo: string) =>
					(
						await makeWorkspace(
							things,
							Workstream,
							{ workspace, name, input: { repos: [`github.example.com/o/${repo}`] }, by: BY },
							ctx,
						)
					).workspace;

				await make(pi, "Shop", "shop");

				const secret = (
					await makeWorkspace(things, Profile, { workspace: pi, name: "Secret", input: {}, by: BY }, ctx)
				).workspace;

				await make(secret, "Vault", "vault");

				// A project is no place of this plugin's, so it is not among its rows.
				const hidden = (
					await makeWorkspace(
						things,
						Project,
						{ workspace: pi, name: "Hidden", input: { folder: ids.folder(folder) }, by: BY },
						ctx,
					)
				).workspace;

				await make(hidden, "Cellar", "cellar");

				for (const workspace of [secret, hidden]) {
					const held = withTicks(await ctx.get(Workspace, { workspace }), "share");
					assert.ok(held);
					await held.setPrivate({ private: true }, ctx);
				}
			});

			h.respond([
				fauxAssistantMessage(
					[
						fauxToolCall("codemode", {
							code: 'return (await tools.pedroklein__places__tools__search({ query: "github.example.com" })).workstreams.map((w) => w.name);',
						}),
					],
					{ stopReason: "toolUse" },
				),
				fauxAssistantMessage([fauxText("Found.")]),
			]);

			assert.equal((await h.ask("Find the workstreams.", context)).status, "done");
			const found = h.results()[0]?.text ?? "";

			assert.match(found, /Shop/);
			assert.doesNotMatch(found, /Vault|Cellar/);
		} finally {
			await h.close(context);
		}
	});
});
