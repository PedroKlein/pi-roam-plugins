// The pets on the server: the ones people kept, and the ones agents drew for somebody to look at.
import {
	allow,
	bool,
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
	type Tx,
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
const AWAY_MAX = 12;
const DRAWN_MAX = 500;
const LOOKS_MAX = 20;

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
const KeptV2 = evolveTable(KeptV1, (table) => table.json("pet", AnyPet));
const Kept = evolveTable(KeptV2, (table) => table.add("away", bool({ default: false })));
const DrawingsV2 = evolveTable(DrawingsV1, (table) => table.json("pet", AnyPet));

const Drawings = evolveTable(DrawingsV2, (table) =>
	table.add("series", str({ default: "" })).index("by_series", ["series", "id"]),
);

const PetStore = petsPlugin.local("pets", {
	version: 1,
	params: {},
	members: {
		kept: queries(obj({ id: str(), pet: Pet, place: opt(WorkspaceId), at: EpochMs, away: bool() }), {
			of: obj({ person: PersonId }),
			by: obj({ id: str() }),
		}),
		drawn: queries(obj({ id: str(), pet: Pet, series: str() }), {
			by: obj({ id: str() }),
			series: obj({ series: str() }),
		}),
		keep: method(obj({ person: PersonId, ...OWNED })),
		putAway: method(obj({ person: PersonId, id: str(), isAway: bool() })),
		letGo: method(obj({ person: PersonId, id: str() })),
		/** `series` is the same for every look of one pet; empty for a pet on its own. */
		draw: method(obj({ pet: Pet, series: str() }), str()),
	},
});

/** Serves everyone's pets, any pet's look, and the agents' hatchery. */
export function servePets(host: FacetHost<PiRoamPrincipal>): void {
	host.serve(PetStore, (_params, self) => {
		const kept = self.table(Kept);
		const drawings = self.table(Drawings);
		const of = ({ person }: { person: PersonId }) => query(Kept).where((row) => eq(row.person, person));

		/** Refuses one more pet of `person` that is away, or here. */
		const makeRoom = async (tx: Tx, person: PersonId, isAway: boolean) => {
			const { items } = await tx.page(kept, of({ person }), PETS_MAX + AWAY_MAX);

			if (items.filter(({ away }) => away === isAway).length >= (isAway ? AWAY_MAX : PETS_MAX)) {
				throw invalid(
					"args",
					isAway
						? `A person has at most ${String(AWAY_MAX)} pets put away.`
						: `A person has at most ${String(PETS_MAX)} pets around. Put one away first.`,
				);
			}
		};

		return {
			kept: self.queries(
				kept,
				{ map: ({ person: _person, pet, ...rest }) => ({ ...rest, pet: pet as Pet }) },
				{ of, by: ({ id }: { id: string }) => query(Kept).where((row) => eq(row.id, id)) },
			),
			drawn: self.queries(
				drawings,
				{ map: ({ pet, ...rest }) => ({ ...rest, pet: pet as Pet }) },
				{
					by: ({ id }: { id: string }) => query(Drawings).where((row) => eq(row.id, id)),
					series: ({ series }: { series: string }) =>
						query(Drawings)
							.where((row) => eq(row.series, series))
							.orderBy((row) => row.id, "desc"),
				},
			),
			keep: async ({ person, id, pet, place }, ctx) => {
				checked(pet);

				return self.tx(async (tx) => {
					const before = await tx.get(kept, { id });

					if (before !== undefined && before.person !== person) {
						throw forbidden("It is somebody else's pet.");
					}

					if (before === undefined) {
						await makeRoom(tx, person, false);
					}

					const { at = epochNow(), away = false } = before ?? {};
					tx.put(kept, { id, person, pet, at, away, ...(place === null ? {} : { place }) });

					return null;
				}, ctx);
			},
			putAway: async ({ person, id, isAway }, ctx) =>
				self.tx(async (tx) => {
					const before = await tx.get(kept, { id });

					if (before?.person === person && before.away !== isAway) {
						await makeRoom(tx, person, isAway);
						tx.put(kept, { ...before, away: isAway });
					}

					return null;
				}, ctx),
			letGo: async ({ person, id }, ctx) =>
				self.tx(async (tx) => {
					if ((await tx.get(kept, { id }))?.person === person) {
						tx.delete(kept, { id });
					}

					return null;
				}, ctx),
			draw: async ({ pet, series }, ctx) => {
				checked(pet);

				return self.tx(async (tx) => {
					const id = uuidv7();
					tx.put(drawings, { id, pet, series });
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
			const kept = self.liveQuery(store.kept.of, { person }, { first: PETS_MAX + AWAY_MAX });

			const those = (isAway: boolean) =>
				self.derive([kept], ([{ rows }]) =>
					rows
						.filter(({ away }) => away === isAway)
						.toSorted((a, b) => a.at - b.at)
						.map(({ id, pet, place }) => ({ id, pet, place: place ?? null })),
				);

			return {
				pets: those(false),
				away: those(true),
				isNew: self.derive([kept], ([{ rows }]) => rows.length === 0),
				putAway: async (which, ctx) => store.putAway({ person, ...which }, ctx),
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

			// One from before looks had a series is the only one of its own.
			const series = self.derive([drawn], ([{ rows }]) => ({
				series: rows.find((row) => row.series !== "")?.series ?? id,
			}));

			const others = self.liveQuery(store.drawn.series, series, { first: LOOKS_MAX });

			return {
				pet: self.derive([kept, drawn], ([a, b]) =>
					a.rows[0] === undefined ? (b.rows[0]?.pet ?? null) : seenByOthers(a.rows[0].pet),
				),
				looks: self.derive([drawn, others], ([own, { rows }]) =>
					(rows.length === 0 ? own.rows : rows.toReversed()).map((look) => ({ id: look.id, pet: look.pet })),
				),
			};
		},
		{ admit: (_params, principal) => constant(principal.kind === "person" ? allow({}) : deny("People look.")) },
	);

	thingServer(host, Hatchery, {
		implement: ({ self }) => {
			const store = self.get(PetStore, {});

			return {
				show: async ({ pet }, ctx) => {
					const by = ctx.principal;
					const series = by?.kind === "worker" ? `${by.session} ${pet.name.trim().toLowerCase()}` : "";

					return store.draw({ pet, series }, ctx);
				},
			};
		},
	});
}

/** A pet somebody kept, without what only they know of it. */
function seenByOthers({ character: _character, nature: _nature, says: _says, tricks: _tricks, ...look }: Pet): Pet {
	return { ...look, about: "" };
}

function checked(pet: Pet): void {
	const [problem] = problemsOf(pet);

	if (problem !== undefined) {
		throw invalid("args", problem);
	}
}
