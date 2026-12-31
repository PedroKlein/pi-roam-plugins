// Comments as Artifacts stored them before people could change them, read after an update.
import assert from "node:assert/strict";
import { cp, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { it } from "node:test";
import { fileURLToPath } from "node:url";
import {
	type Ctx,
	BACKGROUND_CONTEXT as context,
	type PiRoamPrincipal,
	type ThingId,
	type WorkspaceId,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import { makeThing, Things } from "@earendil-works/pi-roam/v1/server";
import { owner, type TestServer, testServer } from "@earendil-works/pi-roam/v1/testing";
import { Talk } from "../artifacts/contract.ts";
import { MockupKind } from "../contract.ts";

const ARTIFACTS = fileURLToPath(new URL("../../artifacts/", import.meta.url));
const ROOT = fileURLToPath(new URL("../", import.meta.url));

it("are still there, and can be changed", async (test) => {
	const old = await mkdtemp(join(tmpdir(), "artifacts-version-1-"));
	test.after(async () => rm(old, { recursive: true, force: true }));
	await cp(ARTIFACTS, old, { recursive: true });
	const store = join(old, "src/talk-store.ts");
	const now = await readFile(store, "utf8");
	const before = now.replace(/const Comments = evolveTable\([\s\S]*?\n\);\n/u, "const Comments = CommentsV1;\n");
	assert.notEqual(before, now);
	await writeFile(store, before);

	const first = await testServer({ plugins: [old, ROOT], bases: "installed" }, context);
	const pi = await first.host.root(async (ctx) => (await ctx.get(Things, {})).pi({}, ctx), context);
	const by = { kind: "person", person: (await owner(first, context)).person } as const;
	const made = { workspace: pi, name: "Hut booking", input: {}, by };

	const mockup = await first.host.root(
		async (ctx) => (await makeThing(await ctx.get(Things, {}), MockupKind, made, ctx)).thing,
		context,
	);

	try {
		await talking(first, pi, mockup, async (talk, ctx) =>
			talk.comment(
				{ id: "c1", on: "map", part: { name: "", path: "", text: "" }, spot: { x: 0, y: 0 }, text: "Bigger" },
				ctx,
			),
		);
	} finally {
		await first.stop(context);
	}

	const second = await testServer({ plugins: [ARTIFACTS, ROOT], bases: "installed", dataDir: first.dataDir }, context);

	try {
		await talking(second, pi, mockup, async (talk, ctx) => {
			const words = async () => (await talk.thread({ comment: "c1", last: 1 }, ctx)).first;
			const { at, text } = await words();
			assert.equal(text, "Bigger");
			await talk.change({ comment: "c1", at, text: "Smaller" }, ctx);
			assert.equal((await words()).text, "Smaller");
		});

		assert.deepEqual(second.errors, []);
	} finally {
		await second.close(context);
	}
});

async function talkAs(ctx: Ctx<PiRoamPrincipal>, workspace: WorkspaceId, artifact: ThingId) {
	const talk = withTicks(await ctx.get(Talk, { workspace, artifact }), "join");
	assert.ok(talk);

	return talk;
}

async function talking(
	server: TestServer,
	workspace: WorkspaceId,
	artifact: ThingId,
	act: (talk: Awaited<ReturnType<typeof talkAs>>, ctx: Ctx<PiRoamPrincipal>) => Promise<unknown>,
): Promise<void> {
	const client = await server.client(await owner(server, context), context);
	await client.root(async (ctx) => act(await talkAs(ctx, workspace, artifact), ctx), context);
}
