// Repos another plugin offers to add, who may add them, and what that plugin learns of a session's repos.
import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, it, mock } from "node:test";
import { fileURLToPath } from "node:url";
import {
	type Ctx,
	BACKGROUND_CONTEXT as context,
	editor,
	type PiRoamPrincipal,
	participant,
	type SessionId,
	sessionOf,
	Workspace,
	type WorkspaceId,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import { ThisDevice } from "@earendil-works/pi-roam/v1/environments";
import { makeThing, makeWorkspace, OneThing, Things } from "@earendil-works/pi-roam/v1/server";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import {
	owner,
	type PagePerson,
	person,
	TEST_MODEL_PROVIDER,
	type TestServer,
	testHarness,
	testServer,
} from "@earendil-works/pi-roam/v1/testing";
import { fauxAssistantMessage, fauxText, fauxToolCall } from "@earendil-works/pi-roam/v1/worker";
import { WorkstreamRepos } from "../contract.server.ts";
import { type ReposId, ReposKind, Workstream } from "../contract.ts";
import { offeredRepos } from "../src/offered.ts";
import { PlacesStore } from "../src/store.ts";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const SOURCES = fileURLToPath(new URL("../../../testing/repo-sources/", import.meta.url));
const LOGIN_SHELL = process.env["SHELL"];
const SHOP = "github.com/northwind/storefront";
const API = "github.com/northwind/payments-api";

type Client = Ctx<PiRoamPrincipal>;

type Party =
	| { readonly kind: "person"; readonly person: PagePerson["person"] }
	| { readonly kind: "agent"; readonly session: SessionId };

let t: TestServer;
let by: { readonly kind: "person"; readonly person: PagePerson["person"] };
let pi: WorkspaceId;
let shop: WorkspaceId;
let folder: string;

const asServer = async <T>(work: (ctx: Client) => Promise<T>): Promise<T> => t.host.root(work, context);

const make = async (
	kind: typeof Workstream | typeof SessionWorkspace,
	workspace: WorkspaceId,
	input: object,
): Promise<WorkspaceId> =>
	asServer(
		async (ctx) =>
			(
				await makeWorkspace(
					await ctx.get(Things, {}),
					kind as typeof Workstream,
					{ workspace, name: "Shop", input, by },
					ctx,
				)
			).workspace,
	);

const someone = async (role: typeof editor | typeof participant): Promise<PagePerson> => {
	const who = await person(t, { name: "Ana", in: [shop], role }, context);
	await closeThisDevice({ kind: "person", person: who.person });

	return who;
};

const closeThisDevice = async (party: Party): Promise<void> => {
	await asServer(async (ctx) => {
		const thing = (await ctx.get(OneThing, { kind: ThisDevice.name })).thing.value;
		const share = withTicks(await ctx.get(Workspace, { workspace: pi }), "share");
		await share?.setRole({ party, role: "none", thing }, ctx);
	});
};

const withRepos = async <T>(
	who: PagePerson,
	work: (repos: Awaited<ReturnType<typeof reposOf>>, ctx: Client) => Promise<T>,
): Promise<T> => (await t.client(who, context)).root(async (ctx) => work(await reposOf(ctx), ctx), context);

const reposOf = async (ctx: Client) => {
	const { repos } = await asServer(async (root) =>
		(await root.get(PlacesStore, {})).thingsAt({ workspace: shop }, root),
	);

	return ctx.get(ReposKind.contract, { workspace: shop, thing: repos as ReposId });
};

const listed = async (): Promise<readonly string[]> =>
	asServer(async (ctx) => (await ctx.get(WorkstreamRepos, {})).all({}, ctx));

beforeEach(async () => {
	folder = await mkdtemp(join(tmpdir(), "places-offered-"));

	await writeFile(
		join(folder, "shell"),
		`#!/bin/sh
case "$*" in *resolve*) echo '{ "path": "${API}", "fullPath": "${folder}" }' ;; *) echo '[]' ;; esac
`,
		{ mode: 0o755 },
	);

	process.env["SHELL"] = join(folder, "shell");
	t = await testServer({ plugins: [ROOT, SOURCES, TEST_MODEL_PROVIDER], bases: "installed" }, context);
	by = { kind: "person", person: (await owner(t, context)).person };
	pi = await asServer(async (ctx) => (await ctx.get(Things, {})).pi({}, ctx));
	shop = await make(Workstream, pi, { repos: [SHOP] });
});

afterEach(async () => {
	process.env["SHELL"] = LOGIN_SHELL;
	await t.close(context);
	await rm(folder, { recursive: true, force: true });
});

it("lets an Editor without This device add what a plugin offers, and says which one can't be searched", async () => {
	await withRepos(await someone(editor), async (repos, ctx) => {
		const find = withTicks(repos, "find");
		assert.ok(find);
		const offered = await find.offered({ query: "payments" }, ctx);
		assert.equal(offered.device, false);

		assert.deepEqual(
			offered.sources.map(({ source, problem }) => [source, problem]),
			[
				["Northwind GitHub", ""],
				["Northwind GitLab", "the server doesn't answer"],
			],
		);

		assert.deepEqual(
			offered.sources[0]?.repos.map(({ identity }) => identity),
			[API, "github.com/northwind/payments-web"],
		);

		assert.deepEqual((await find.offered({ query: "p" }, ctx)).sources, []);
		await find.add({ repo: API }, ctx);
		await find.remove({ repo: SHOP }, ctx);
	});

	assert.deepEqual(await listed(), [API]);
});

it("gives a Participant no way to add or remove a repo, not even by its exact name", async () => {
	await withRepos(await someone(participant), async (repos) => {
		const given = repos as unknown as Record<string, unknown>;
		assert.equal(typeof given["connect"], "function");
		assert.equal(given["add"], undefined);
		assert.equal(given["remove"], undefined);

		return Promise.resolve();
	});
});

it("goes on without a source that doesn't answer", async () => {
	mock.timers.enable({ apis: ["setTimeout"] });

	try {
		const answers = asServer(async (ctx) =>
			offeredRepos(
				[
					{ name: "Slow", find: async () => new Promise(() => undefined) },
					{ name: "Quick", find: async () => Promise.resolve([{ identity: API, description: "" }]) },
				],
				"pay",
				ctx,
			),
		);

		await new Promise(setImmediate);
		mock.timers.tick(10_000);

		assert.deepEqual(
			(await answers).map(({ source, repos, problem }) => [source, repos.length, problem]),
			[
				["Slow", 0, "no answer"],
				["Quick", 1, ""],
			],
		);
	} finally {
		mock.timers.reset();
	}
});

it("tells other plugins the repos of the nearest workstream around a session, and of all", async () => {
	const inner = await make(Workstream, shop, { repos: [API, SHOP] });
	const inShop = await make(SessionWorkspace, shop, {});
	const inInner = await make(SessionWorkspace, inner, {});
	const inPi = await make(SessionWorkspace, pi, {});

	await asServer(async (ctx) => {
		const repos = await ctx.get(WorkstreamRepos, {});
		assert.deepEqual(await repos.of({ session: sessionOf(inShop) }, ctx), [SHOP]);
		assert.deepEqual(await repos.of({ session: sessionOf(inInner) }, ctx), [API, SHOP]);
		assert.deepEqual(await repos.of({ session: sessionOf(inPi) }, ctx), []);
	});

	assert.deepEqual([...(await listed())].toSorted(), [API, SHOP]);
});

for (const device of [true, false]) {
	it(`${device ? "lets an agent with" : "refuses an agent without"} This device change the repos`, async () => {
		const h = await testHarness(t, { plugins: [ROOT] }, context);

		try {
			// Above the session, as a workstream's Repos are: the session holds it from its own place.
			const thing = await asServer(async (ctx) => {
				const repos = { workspace: pi, name: "Repos", input: { repos: [SHOP] }, by };

				return (await makeThing(await ctx.get(Things, {}), ReposKind, repos, ctx)).thing;
			});

			await h.held(thing, () => true, context);

			if (!device) {
				await closeThisDevice({ kind: "agent", session: h.session });
			}

			const change = async (tool: string, repo: string): Promise<boolean | undefined> => {
				const code = `return await tools.pedroklein__places__tools__${tool}({ repo: "${repo}" });`;

				h.respond([
					fauxAssistantMessage([fauxToolCall("codemode", { code })], { stopReason: "toolUse" }),
					fauxAssistantMessage([fauxText("Done.")]),
				]);

				await h.ask("Change the repos.", context);

				return h.results().at(-1)?.text.includes("Only an Editor changes this workstream's repos");
			};

			assert.equal(await change("untrack", SHOP), !device);
			assert.equal(await change("track", API), !device);

			const left = await asServer(
				async (ctx) => (await ctx.get(ReposKind.contract, { workspace: pi, thing })).repos?.value,
			);

			assert.deepEqual(left, device ? [API] : [SHOP]);
		} finally {
			await h.close(context);
		}
	});
}
