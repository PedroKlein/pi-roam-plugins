import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { it } from "node:test";
import { fileURLToPath } from "node:url";
import { arr, BACKGROUND_CONTEXT as context, editor, method, nul, obj, viewer } from "@earendil-works/pi-roam/v1";
import { makeThing, Things } from "@earendil-works/pi-roam/v1/server";
import { owner, testServer } from "@earendil-works/pi-roam/v1/testing";
import { Note, Read, type ReadsId, ReadsKind } from "../contract.ts";
import { messages } from "../messages.ts";
import { reposPlugin } from "../plugin.ts";
import { LIB, SHOP } from "./shop.ts";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const READ = { by: SHOP, repo: LIB, version: "v1.2.0", reason: "The cart." };
const NOTE = { id: "a1b2c3d4", repo: LIB, text: "A cart holds 50 lines at most.", on: "2026-12-26" };

/** The part of version 1's contract that stores something, before a list could be kept in a repo. */
const ReadsKind1 = reposPlugin.thing("reads", {
	version: 1,
	make: { atLeast: editor },
	state: { reads: arr(Read, { max: 1000 }), notes: arr(Note, { max: 5000 }) },
	methods: { put: method(obj({ read: Read, note: Note }), nul()) },
	ticks: {
		read: { label: messages.message("tickRead"), gives: ["reads", "notes"], atLeast: viewer },
		edit: { label: messages.message("tickEdit"), gives: ["read", "put"], atLeast: editor },
	},
});

/** The plugin's server as it stored them. */
const SERVER_1 = `
import { arr, defineFacet, editor, method, nul, obj, opt, plugin, str, viewer } from "@earendil-works/pi-roam/v1";
import { thingServer } from "@earendil-works/pi-roam/v1/server";

const Repo = str({ min: 5, max: 300, pattern: "^[^/@:\\\\s]+\\\\.[^/@:\\\\s]+/[^/\\\\s]+/[^/\\\\s]+$" });
const Version = str({ min: 1, max: 100, pattern: "^[A-Za-z0-9@][^\\\\s]*$" });
const Read = obj({
	by: Repo,
	repo: Repo,
	version: opt(Version),
	reason: str({ min: 1, max: 300 }),
	package: opt(str({ min: 1, max: 214, pattern: "^\\\\S+$" })),
});
const Note = obj({
	id: str({ min: 1, max: 40 }),
	repo: Repo,
	text: str({ min: 1, max: 600 }),
	on: str({ pattern: "^\\\\d{4}-\\\\d{2}-\\\\d{2}$" }),
	version: opt(Version),
});
const repos = plugin("${reposPlugin.name}");
const Kind = repos.thing("reads", {
	version: 1,
	make: { atLeast: editor },
	state: { reads: arr(Read, { max: 1000 }), notes: arr(Note, { max: 5000 }) },
	methods: { put: method(obj({ read: Read, note: Note }), nul()) },
	ticks: {
		read: { label: { namespace: "pedroklein.repos", key: "tickRead", params: [] }, gives: ["reads", "notes"], atLeast: viewer },
		edit: { label: { namespace: "pedroklein.repos", key: "tickEdit", params: [] }, gives: ["read", "put"], atLeast: editor },
	},
});
const List = repos.thingValue(Kind, "list", { version: 1, schema: arr(Read, { max: 1000 }), empty: [] });
const Notes = repos.thingValue(Kind, "notes", { version: 1, schema: arr(Note, { max: 5000 }), empty: [] });

export default defineFacet((host) => {
	thingServer(host, Kind, {
		values: [List, Notes],
		implement: ({ thing, self }) => {
			const reads = List.at(self, thing);
			const notes = Notes.at(self, thing);
			return {
				reads: () => reads.value,
				notes: () => notes.value,
				put: async ({ read, note }, ctx) => {
					await reads.update((all) => [...all, read], ctx);
					await notes.update((all) => [...all, note], ctx);
				},
			};
		},
	});
});
`;

it("keeps what version 1 stored", async (test) => {
	const old = await mkdtemp(join(tmpdir(), "repos-version-1-"));
	test.after(async () => rm(old, { recursive: true, force: true }));

	await writeFile(
		join(old, "plugin.json"),
		JSON.stringify({ name: reposPlugin.name, version: "0.0.1", title: "Repos", description: "Version 1." }),
	);

	await writeFile(join(old, "server.ts"), SERVER_1);

	const before = await testServer({ plugins: [old], bases: "installed" }, context);
	const pi = await before.host.root(async (ctx) => (await ctx.get(Things, {})).pi({}, ctx), context);
	let thing: ReadsId;

	try {
		const as = await owner(before, context);

		thing = await before.host.root(async (ctx) => {
			const by = { kind: "person", person: as.person } as const;
			const place = { workspace: pi, name: "Repos", input: {}, by };

			return (await makeThing(await ctx.get(Things, {}), ReadsKind1, place, ctx)).thing;
		}, context);

		await (await before.client(as, context)).root(async (ctx) => {
			const reads = await ctx.get(ReadsKind1.contract, { workspace: pi, thing });
			await reads.put?.({ read: READ, note: NOTE }, ctx);
		}, context);
	} finally {
		await before.stop(context);
	}

	const now = await testServer({ plugins: [ROOT], bases: "installed", dataDir: before.dataDir }, context);

	try {
		await (await now.client(await owner(now, context), context)).root(async (ctx) => {
			const { reads, notes } = await ctx.get(ReadsKind.contract, { workspace: pi, thing });
			assert.ok(reads && notes);
			const [read, noted] = [await reads.watch(ctx), await notes.watch(ctx)];
			assert.deepEqual([read.value, noted.value], [[READ], [NOTE]]);
			await read.stop();
			await noted.stop();
		}, context);

		assert.deepEqual(now.errors, []);
	} finally {
		await now.close(context);
	}
});
