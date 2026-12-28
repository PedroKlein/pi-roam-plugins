import assert from "node:assert/strict";
import { copyFile, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { it } from "node:test";
import { fileURLToPath } from "node:url";
import {
	arr,
	BACKGROUND_CONTEXT as context,
	method,
	nul,
	obj,
	PersonId,
	Server,
	str,
	union,
	until,
	WorkspaceId,
	whileFollowed,
} from "@earendil-works/pi-roam/v1";
import { owner, type TestServer, testServer } from "@earendil-works/pi-roam/v1/testing";
import { Look, Mine } from "../contract.ts";
import { petsPlugin } from "../plugin.ts";
import { FirstPet } from "../src/first-pet.ts";
import type { Drawn } from "../src/pet.ts";

const ROOT = fileURLToPath(new URL("../", import.meta.url));

const KITE: Drawn = {
	pet: 1,
	name: "Kite",
	about: "A kite",
	size: [10, 10],
	colours: [{ key: "r", hex: "#ff0000" }],
	gait: "float",
	says: { calm: ["Up here."] },
	parts: [{ name: "sail", at: [2, 2], rows: [".rr.", "rrrr", ".rr."] }],
};

const Owned1 = obj({ id: str({ min: 1, max: 100 }), pet: FirstPet, place: union([WorkspaceId, nul()]) });

const Mine1 = petsPlugin.remote("mine", {
	version: 1,
	params: {},
	hostAddress: () => Server(),
	admission: obj({ person: PersonId }),
	state: { pets: whileFollowed(arr(Owned1)) },
	methods: { keep: method(Owned1), letGo: method(obj({ id: str({ min: 1, max: 100 }) })) },
});

const TRICK = { name: "loop", steps: [{ ms: 400, turn: 360 }] };

/** The plugin's server as it stored pets: `keep` also puts the pet among the drawings. */
const SERVER_1 = `
import {
	allow, arr, constant, defineFacet, EpochMs, epochNow, json, method, nul, obj, opt, PersonId, plugin, Server, str, union, WorkspaceId, whileFollowed,
} from "@earendil-works/pi-roam/v1";
import { FirstPet } from "./first-pet.ts";

const pets = plugin("${petsPlugin.name}");
const Kept = pets.table("kept", {
	version: 1,
	columns: { id: str(), person: PersonId, place: opt(WorkspaceId), pet: json(FirstPet, { version: 1 }), at: EpochMs },
	key: ["id"],
	indexes: { by_person: ["person", "id"] },
});
const Drawings = pets.table("drawings", {
	version: 1,
	columns: { id: str(), pet: json(FirstPet, { version: 1 }) },
	key: ["id"],
});
const Owned = obj({ id: str({ min: 1, max: 100 }), pet: FirstPet, place: union([WorkspaceId, nul()]) });
const Store = pets.local("pets", {
	version: 1,
	params: {},
	members: { keep: method(obj({ person: PersonId, id: str(), pet: FirstPet })) },
});
const Mine = pets.remote("mine", {
	version: 1,
	params: {},
	hostAddress: () => Server(),
	admission: obj({ person: PersonId }),
	state: { pets: whileFollowed(arr(Owned)) },
	methods: { keep: method(Owned), letGo: method(obj({ id: str({ min: 1, max: 100 }) })) },
});

export default defineFacet((host) => {
	host.serve(Store, (_params, self) => {
		const kept = self.table(Kept);
		const drawings = self.table(Drawings);

		return {
			keep: async ({ person, id, pet }, ctx) =>
				self.tx(async (tx) => {
					tx.put(kept, { id, person, pet, at: epochNow() });
					tx.put(drawings, { id: "drawn", pet });
					return null;
				}, ctx),
		};
	});
	host.serve(
		Mine,
		(_params, _principal, { person }, self) => {
			const store = self.get(Store, {});
			return {
				pets: self.derive([], () => []),
				keep: async ({ id, pet }, ctx) => store.keep({ person, id, pet }, ctx),
				letGo: async () => null,
			};
		},
		{ admit: (_params, principal) => constant(allow({ person: principal.person })) },
	);
});
`;

const keep = async (t: TestServer, pet: Drawn, Pets: typeof Mine | typeof Mine1 = Mine): Promise<void> =>
	(await t.client(await owner(t, context), context)).root(async (ctx) => {
		await (await ctx.get(Pets, {})).keep({ id: "kite", pet, place: null }, ctx);
	}, context);

const stored = async (t: TestServer) =>
	(await t.client(await owner(t, context), context)).root(
		async (ctx) => ({
			pets: (await until((await ctx.get(Mine, {})).pets, () => true, ctx)).map(({ pet }) => pet),
			drawn: await until((await ctx.get(Look, { id: "drawn" })).pet, () => true, ctx),
		}),
		context,
	);

it("keeps the pets version 0.1.0 stored, which learn new tricks", async (test) => {
	const old = await mkdtemp(join(tmpdir(), "pets-version-1-"));
	test.after(async () => rm(old, { recursive: true, force: true }));

	await writeFile(
		join(old, "plugin.json"),
		JSON.stringify({ name: petsPlugin.name, version: "0.1.0", title: "Pets", description: "Version 1." }),
	);

	await copyFile(join(ROOT, "src/first-pet.ts"), join(old, "first-pet.ts"));
	await writeFile(join(old, "server.ts"), SERVER_1);

	const before = await testServer({ plugins: [old], bases: "installed" }, context);

	try {
		await keep(before, KITE, Mine1);
	} finally {
		await before.stop(context);
	}

	const now = await testServer({ plugins: [ROOT], bases: "installed", dataDir: before.dataDir }, context);

	try {
		assert.deepEqual(await stored(now), { pets: [KITE], drawn: KITE });
		const taught = { ...KITE, tricks: [TRICK] };
		await keep(now, taught);
		assert.deepEqual(await stored(now), { pets: [taught], drawn: KITE });
		assert.deepEqual(now.errors, []);
	} finally {
		await now.close(context);
	}
});
