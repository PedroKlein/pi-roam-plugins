import assert from "node:assert/strict";
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import {
	type Ctx,
	BACKGROUND_CONTEXT as context,
	editor,
	type PiRoamPrincipal,
	type Reference,
	Workspace,
	type WorkspaceId,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import { OneThing, Things } from "@earendil-works/pi-roam/v1/server";
import { owner, person, type TestServer, testServer } from "@earendil-works/pi-roam/v1/testing";
import { IndexKind } from "../contract.ts";
import { exportPlace, type Imported, importFolder } from "../src/files.ts";
import { PlacesStore } from "../src/store.ts";

const ROOT = fileURLToPath(new URL("../", import.meta.url));

let t: TestServer;
let folder: string;

beforeEach(async () => {
	t = await testServer({ plugins: [ROOT], bases: "installed" }, context);
	folder = await mkdtemp(join(tmpdir(), "places-files-"));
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

/** Work (a profile with an MCP server and instructions) holding kms (a workstream with repos and memory). */
async function writeTree(): Promise<string> {
	const work = join(folder, "places", "work");
	const kms = join(work, "kms");
	await mkdir(join(work, "skills", "review"), { recursive: true });
	await mkdir(kms, { recursive: true });

	await writeFile(
		join(work, "place.json"),
		JSON.stringify({ id: "work", kind: "profile", name: "Work", mcp: { docs: { url: "https://docs.dev/mcp" } } }),
	);

	await writeFile(join(work, "instructions.md"), "Work rules.\n");
	await writeFile(join(work, "skills", "review", "SKILL.md"), "---\nname: review\ndescription: Reviews.\n---\n");

	await writeFile(
		join(kms, "place.json"),
		JSON.stringify({ id: "work.kms", kind: "workstream", name: "kms", repos: ["github.example.com/strat/kms"] }),
	);

	await writeFile(join(kms, "memory.md"), "- kms rotates keys daily\n");

	return work;
}

async function importIt(work: string): Promise<Imported> {
	return withDeps(async ({ things, store, pi }, ctx) =>
		importFolder({ folder: work, parent: pi }, { things, store }, ctx),
	);
}

async function places(): Promise<{ name: string; kind: string; memory: string; repos: string[]; fileId: string }[]> {
	return withDeps(async ({ store }, ctx) =>
		(await store.all({}, ctx))
			.map(({ name, kind, memory, repos, fileId }) => ({ name, kind, memory, repos, fileId }))
			.sort((a, b) => a.name.localeCompare(b.name)),
	);
}

/** What applying `workspace`'s `place.json` did, once it was applied: a new place's is applied after it is made. */
async function appliedAt(workspace: WorkspaceId): Promise<{ at: number; problems: string[] }> {
	return withDeps(async ({ store }, ctx) => {
		for (let i = 0; i < 100; i++) {
			const [config] = await store.configAt({ workspace }, ctx);

			if (config !== undefined && config.report.at > 0) {
				return config.report;
			}

			await new Promise((resolve) => {
				setTimeout(resolve, 50);
			});
		}

		throw new Error("place.json wasn't applied");
	});
}

describe("import", () => {
	it("makes a place per place.json, nested as the folders are, with the file's repos and memory", async () => {
		const report = await importIt(await writeTree());

		assert.deepEqual(report.made, ["Work", "Work → kms"]);
		assert.deepEqual(report.problems, []);

		assert.deepEqual(await places(), [
			{
				name: "kms",
				kind: "workstream",
				memory: "- kms rotates keys daily",
				repos: ["github.example.com/strat/kms"],
				fileId: "work.kms",
			},
			{ name: "Work", kind: "profile", memory: "", repos: [], fileId: "work" },
		]);
	});

	it("applies the profile's place.json without a problem while the workstreams below are being made", async () => {
		const work = await writeTree();
		const { workspace } = await importIt(work);
		const report = await appliedAt(workspace as WorkspaceId);

		assert.deepEqual(report.problems, []);
	});

	it("updates the places it imported before instead of making them again", async () => {
		const work = await writeTree();
		await importIt(work);

		await writeFile(
			join(work, "kms", "place.json"),
			JSON.stringify({ id: "work.kms", kind: "workstream", name: "kms", repos: ["github.example.com/strat/other"] }),
		);

		const again = await importIt(work);

		assert.deepEqual(again.made, []);
		assert.deepEqual(again.updated, ["Work", "Work → kms"]);

		const kms = (await places()).find((p) => p.name === "kms");
		assert.deepEqual(kms?.repos, ["github.example.com/strat/other"]);
		assert.equal((await places()).length, 2);
	});
});

describe("export", () => {
	it("writes a place and the places in it as folders an import takes back", async () => {
		const report = await importIt(await writeTree());
		const out = join(folder, "out");

		await withDeps(async ({ store }, ctx) =>
			exportPlace({ workspace: report.workspace, folder: out, memory: true }, store, ctx),
		);

		const work = JSON.parse(await readFile(join(out, "work", "place.json"), "utf8")) as Record<string, unknown>;
		const kms = JSON.parse(await readFile(join(out, "work", "kms", "place.json"), "utf8")) as Record<string, unknown>;

		assert.deepEqual(work, {
			id: "work",
			kind: "profile",
			name: "Work",
			mcp: { docs: { url: "https://docs.dev/mcp" } },
		});

		assert.deepEqual(kms, {
			id: "work.kms",
			kind: "workstream",
			name: "kms",
			repos: ["github.example.com/strat/kms"],
		});

		assert.equal(await readFile(join(out, "work", "instructions.md"), "utf8"), "Work rules.\n");
		assert.match(await readFile(join(out, "work", "skills", "review", "SKILL.md"), "utf8"), /name: review/);
		assert.equal(await readFile(join(out, "work", "kms", "memory.md"), "utf8"), "- kms rotates keys daily\n");
	});

	it("names places by their name in Roam now, after a rename", async () => {
		const report = await importIt(await writeTree());

		await t.host.root(async (ctx) => {
			const held = await ctx.get(Workspace, { workspace: report.workspace as WorkspaceId });
			await held.setName?.({ name: "Job" }, ctx);
		}, context);

		const out = join(folder, "renamed");

		await withDeps(async ({ store }, ctx) =>
			exportPlace({ workspace: report.workspace, folder: out, memory: false }, store, ctx),
		);

		const job = JSON.parse(await readFile(join(out, "job", "place.json"), "utf8")) as Record<string, unknown>;
		assert.equal(job["name"], "Job");
		assert.equal(job["id"], "work");
	});

	it("leaves out a Private place whoever exports isn't in", async () => {
		await owner(t, context);
		const { workspace } = await importIt(await writeTree());

		const [pi, index] = await withDeps(async (deps, ctx) => {
			const kms = (await deps.store.byFileId({ fileId: "work.kms" }, ctx)) as WorkspaceId;
			await withTicks(await ctx.get(Workspace, { workspace: kms }), "share")?.setPrivate({ private: true }, ctx);

			return [deps.pi, (await ctx.get(OneThing, { kind: IndexKind.name })).thing.value] as const;
		});

		const ana = await person(t, { name: "Ana", in: [pi], role: editor }, context);
		const out = join(folder, "out");

		await (await t.client(ana, context)).root(async (ctx) => {
			const files = withTicks(await ctx.get(IndexKind.contract, { workspace: pi, thing: index }), "files");
			assert.ok(files);
			await files.exportPlace({ workspace, folder: out, memory: true }, ctx);
		}, context);

		assert.deepEqual((await readdir(join(out, "work"))).toSorted(), ["instructions.md", "place.json", "skills"]);
	});
});
