// The pets on the server: the ones people kept, and the ones agents drew for somebody to look at.
import {
	allow,
	constant,
	deny,
	EpochMs,
	epochNow,
	eq,
	evolveTable,
	type FacetHost,
	forbidden,
	invalid,
	json,
	method,
	obj,
	opt,
	PersonId,
	type PiRoamPrincipal,
	queries,
	query,
	str,
	unknown,
	uuidv7,
	WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { thingServer } from "@earendil-works/pi-roam/v1/server";
import { Hatchery, Look, Mine, OWNED } from "../contract.ts";
import { petsPlugin } from "../plugin.ts";
import { FirstPet } from "./first-pet.ts";
import { Pet, problemsOf } from "./pet.ts";

/** Each is looked at by every page of its person. */
const PETS_MAX = 8;
const DRAWN_MAX = 500;

const KeptV1 = petsPlugin.table("kept", {
	version: 1,
	columns: { id: str(), person: PersonId, place: opt(WorkspaceId), pet: json(FirstPet, { version: 1 }), at: EpochMs },
	key: ["id"],
	indexes: { by_person: ["person", "id"] },
});

const DrawingsV1 = petsPlugin.table("drawings", {
	version: 1,
	columns: { id: str(), pet: json(FirstPet, { version: 1 }) },
	key: ["id"],
});

/** Any pet, which is checked before it is kept: what a pet can have grows without another version. */
const AnyPet = json(unknown(), { version: 2, migrate: (first) => first });
const Kept = evolveTable(KeptV1, (table) => table.json("pet", AnyPet));
const Drawings = evolveTable(DrawingsV1, (table) => table.json("pet", AnyPet));

const PetStore = petsPlugin.local("pets", {
	version: 1,
	params: {},
	members: {
		kept: queries(obj({ id: str(), pet: Pet, place: opt(WorkspaceId), at: EpochMs }), {
			of: obj({ person: PersonId }),
			by: obj({ id: str() }),
		}),
		drawn: queries(obj({ pet: Pet }), { by: obj({ id: str() }) }),
		keep: method(obj({ person: PersonId, ...OWNED })),
		letGo: method(obj({ person: PersonId, id: str() })),
		draw: method(obj({ pet: Pet }), str()),
	},
});

/** Serves everyone's pets, any pet's look, and the agents' hatchery. */
export function servePets(host: FacetHost<PiRoamPrincipal>): void {
	host.serve(PetStore, (_params, self) => {
		const kept = self.table(Kept);
		const drawings = self.table(Drawings);
		const of = ({ person }: { person: PersonId }) => query(Kept).where((row) => eq(row.person, person));

		return {
			kept: self.queries(
				kept,
				{ map: ({ person: _person, pet, ...rest }) => ({ ...rest, pet: pet as Pet }) },
				{ of, by: ({ id }: { id: string }) => query(Kept).where((row) => eq(row.id, id)) },
			),
			drawn: self.queries(
				drawings,
				{ map: ({ pet }) => ({ pet: pet as Pet }) },
				{ by: ({ id }: { id: string }) => query(Drawings).where((row) => eq(row.id, id)) },
			),
			keep: async ({ person, id, pet, place }, ctx) => {
				checked(pet);

				return self.tx(async (tx) => {
					const before = await tx.get(kept, { id });

					if (before !== undefined && before.person !== person) {
						throw forbidden("It is somebody else's pet.");
					}

					if (before === undefined && (await tx.page(kept, of({ person }), PETS_MAX)).items.length >= PETS_MAX) {
						throw invalid("args", `A person has at most ${String(PETS_MAX)} pets.`);
					}

					const at = before?.at ?? epochNow();
					tx.put(kept, { id, person, pet, at, ...(place === null ? {} : { place }) });

					return null;
				}, ctx);
			},
			letGo: async ({ person, id }, ctx) =>
				self.tx(async (tx) => {
					if ((await tx.get(kept, { id }))?.person === person) {
						tx.delete(kept, { id });
					}

					return null;
				}, ctx),
			draw: async ({ pet }, ctx) => {
				checked(pet);

				return self.tx(async (tx) => {
					const id = uuidv7();
					tx.put(drawings, { id, pet });
					const [oldest, ...others] = (await tx.page(drawings, query(Drawings), DRAWN_MAX)).items;

					if (oldest !== undefined && others.length === DRAWN_MAX - 1) {
						tx.delete(drawings, { id: oldest.id });
					}

					return id;
				}, ctx);
			},
		};
	});

	host.serve(
		Mine,
		(_params, _principal, { person }, self) => {
			const store = self.get(PetStore, {});

			return {
				pets: self.derive([self.liveQuery(store.kept.of, { person }, { first: PETS_MAX })], ([{ rows }]) =>
					rows.toSorted((a, b) => a.at - b.at).map(({ id, pet, place }) => ({ id, pet, place: place ?? null })),
				),
				keep: async (owned, ctx) => store.keep({ person, ...owned }, ctx),
				letGo: async ({ id }, ctx) => store.letGo({ person, id }, ctx),
			};
		},
		{
			admit: (_params, principal) =>
				constant(principal.kind === "person" ? allow({ person: principal.person }) : deny("Pets are a person's.")),
		},
	);

	host.serve(
		Look,
		({ id }, _principal, _admitted, self) => {
			const store = self.get(PetStore, {});
			const kept = self.liveQuery(store.kept.by, { id }, { first: 1 });
			const drawn = self.liveQuery(store.drawn.by, { id }, { first: 1 });

			return { pet: self.derive([kept, drawn], ([a, b]) => a.rows[0]?.pet ?? b.rows[0]?.pet ?? null) };
		},
		{ admit: (_params, principal) => constant(principal.kind === "person" ? allow({}) : deny("People look.")) },
	);

	thingServer(host, Hatchery, {
		implement: ({ self }) => {
			const store = self.get(PetStore, {});

			return { show: async (drawn, ctx) => store.draw(drawn, ctx) };
		},
	});
}

function checked(pet: Pet): void {
	const [problem] = problemsOf(pet);

	if (problem !== undefined) {
		throw invalid("args", problem);
	}
}
