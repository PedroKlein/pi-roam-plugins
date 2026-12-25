import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import {
	type Ctx,
	BACKGROUND_CONTEXT as context,
	type PiRoamPrincipal,
	type ThingId,
	type WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { McpServerKind } from "@earendil-works/pi-roam/v1/mcp";
import { SkillsKind } from "@earendil-works/pi-roam/v1/prompt";
import { makeWorkspace, Things } from "@earendil-works/pi-roam/v1/server";
import { type TestServer, testServer } from "@earendil-works/pi-roam/v1/testing";
import { Profile, Workstream } from "../contract.ts";
import { placesPlugin } from "../plugin.ts";
import { applyPlaceFile } from "../src/apply.ts";
import { PlacesStore } from "../src/store.ts";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const BY = { kind: "plugin", plugin: placesPlugin.name } as const;

let t: TestServer;
let folder: string;

beforeEach(async () => {
	t = await testServer({ plugins: [ROOT], bases: "installed" }, context);
	folder = await mkdtemp(join(tmpdir(), "places-"));
});

afterEach(async () => {
	try {
		await t.close(context);
	} finally {
		await rm(folder, { recursive: true, force: true });
	}
});

async function asServer<T>(fn: (ctx: Ctx<PiRoamPrincipal>) => Promise<T>): Promise<T> {
	return t.host.root(fn, context);
}

async function managedKinds(workspace: WorkspaceId): Promise<string[]> {
	return asServer(async (ctx) => {
		const store = await ctx.get(PlacesStore, {});
		const things = await ctx.get(Things, {});

		try {
			const rows = await store.managedOf({ workspace }, ctx);
			const kinds = await Promise.all(rows.map(async (row) => things.kindOf({ thing: row.thing as ThingId }, ctx)));

			return kinds.map((kind) => kind ?? "").sort((a, b) => a.localeCompare(b));
		} finally {
			store.release();
			things.release();
		}
	});
}

async function eventually<T>(read: () => Promise<T>, ok: (value: T) => boolean): Promise<T> {
	for (let i = 0; i < 100; i++) {
		const value = await read();

		if (ok(value)) {
			return value;
		}

		await new Promise((resolve) => {
			setTimeout(resolve, 50);
		});
	}

	return read();
}

describe("a profile with a config folder", () => {
	it("makes the MCP servers and switches its place.json asks for, as Roam's own items", async () => {
		await writeFile(
			join(folder, "place.json"),
			JSON.stringify({ mcp: { docs: { url: "https://mcp.example.com/docs" } }, skills: { user: false } }),
		);

		const workspace = await asServer(async (ctx) => {
			const things = await ctx.get(Things, {});

			try {
				const pi = await things.pi({}, ctx);

				const made = await makeWorkspace(
					things,
					Profile,
					{ workspace: pi, name: "Work", input: { configFolder: folder }, by: BY },
					ctx,
				);

				return made.workspace;
			} finally {
				things.release();
			}
		});

		const kinds = await eventually(
			async () => managedKinds(workspace),
			(found) => found.length === 2,
		);

		assert.deepEqual(
			kinds,
			[McpServerKind.name, SkillsKind.name].sort((a, b) => a.localeCompare(b)),
		);
	});
});

describe("applying place.json again", () => {
	it("leaves what didn't change, remakes what changed and removes what went", async () => {
		const file = join(folder, "place.json");

		await writeFile(
			file,
			JSON.stringify({ mcp: { a: { url: "https://a.dev/mcp" }, b: { url: "https://b.dev/mcp" } } }),
		);

		const workspace = await asServer(async (ctx) => {
			const things = await ctx.get(Things, {});

			try {
				const pi = await things.pi({}, ctx);

				return (
					await makeWorkspace(
						things,
						Profile,
						{ workspace: pi, name: "W", input: { configFolder: folder }, by: BY },
						ctx,
					)
				).workspace;
			} finally {
				things.release();
			}
		});

		await eventually(
			async () => managedKinds(workspace),
			(found) => found.length === 2,
		);

		await writeFile(
			file,
			JSON.stringify({
				mcp: { a: { url: "https://a.dev/mcp" }, c: { url: "https://c.dev/mcp" }, b: { url: "https://b2.dev/mcp" } },
			}),
		);

		const first = await apply(workspace);
		const second = await apply(workspace);

		assert.deepEqual(
			[...first.applied].sort((x, y) => x.localeCompare(y)),
			["changed MCP server b", "made MCP server c"],
		);

		assert.deepEqual(second.applied, []);

		await writeFile(file, JSON.stringify({ mcp: { a: { url: "https://a.dev/mcp" } } }));
		const third = await apply(workspace);

		assert.equal(third.applied.length, 2);
		assert.deepEqual(await managedKinds(workspace), [McpServerKind.name]);
	});
});

async function apply(workspace: WorkspaceId): Promise<{ applied: string[]; problems: string[] }> {
	return asServer(async (ctx) => {
		const store = await ctx.get(PlacesStore, {});
		const things = await ctx.get(Things, {});

		try {
			return await applyPlaceFile({ workspace, folder }, { things, store }, ctx);
		} finally {
			store.release();
			things.release();
		}
	});
}

describe("nesting", () => {
	it("refuses a profile inside a workstream", async () => {
		await mkdir(join(folder, "skills"), { recursive: true });

		await assert.rejects(
			asServer(async (ctx) => {
				const things = await ctx.get(Things, {});

				try {
					const pi = await things.pi({}, ctx);

					const { workspace } = await makeWorkspace(
						things,
						Workstream,
						{ workspace: pi, name: "kms", input: {}, by: BY },
						ctx,
					);

					return await makeWorkspace(things, Profile, { workspace, name: "Inner", input: {}, by: BY }, ctx);
				} finally {
					things.release();
				}
			}),
			/profile can't live inside a workstream/,
		);
	});
});
