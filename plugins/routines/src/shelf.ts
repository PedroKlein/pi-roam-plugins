// The templates each person keeps.
import {
	arr,
	bool,
	eq,
	evolveTable,
	type FacetHost,
	invalid,
	json,
	method,
	obj,
	PersonId,
	type PiRoamPrincipal,
	queries,
	query,
	type Static,
	str,
	uuidv7,
} from "@earendil-works/pi-roam/v1";
import { FirstTemplate, Kept, SecondTemplate, Template } from "../contract.ts";
import { routinesPlugin } from "../plugin.ts";

const KEPT_MAX = 100;
const Key = { person: PersonId, id: str() };

const RowsV1 = routinesPlugin.table("templates", {
	version: 1,
	columns: { ...Key, template: json(FirstTemplate, { version: 1 }) },
	key: ["person", "id"],
});

const RowsV2 = evolveTable(RowsV1, (t) =>
	t.add("lent", bool({ default: false })).index("by_lent", ["lent", "person", "id"]),
);

const RowsV3 = evolveTable(RowsV2, (t) =>
	t.json("template", json(FirstTemplate, { version: 2, migrate: (old) => old as Static<typeof FirstTemplate> })),
);

const RowsV4 = evolveTable(RowsV3, (t) =>
	t.json("template", json(SecondTemplate, { version: 3, migrate: (old) => old as Static<typeof SecondTemplate> })),
);

const Rows = evolveTable(RowsV4, (t) =>
	t.json("template", json(Template, { version: 4, migrate: (old) => old as Template })),
);

/** Enough for agents to choose from. */
const LENT_MAX = 200;

/** Holds everyone's templates. */
export const Shelf = routinesPlugin.local("shelf", {
	version: 1,
	params: {},
	members: {
		kept: queries(Kept, { of: obj({ person: PersonId }) }),
		/** Those that agents may draft from, whoever keeps them. */
		lent: method(obj({}), arr(Kept)),
		keep: method(obj({ person: PersonId, template: Template, lent: bool() })),
		lend: method(obj({ ...Key, lent: bool() })),
		drop: method(obj(Key)),
	},
});

const keptOf = ({ id, template, lent }: Kept): Kept => ({ id, template, lent });

/** Serves the shelf. */
export function serveShelf(host: FacetHost<PiRoamPrincipal>): void {
	host.serve(Shelf, (_params, self) => {
		const rows = self.table(Rows);
		const of = ({ person }: { person: PersonId }) => query(Rows).where((row) => eq(row.person, person));

		return {
			kept: self.queries(rows, { map: keptOf }, { of }),
			lent: async (_args, ctx) => {
				const { items } = await self.tx(
					async (tx) =>
						tx.page(
							rows,
							query(Rows).where((row) => eq(row.lent, true)),
							LENT_MAX,
						),
					ctx,
				);

				return items.map(keptOf);
			},
			lend: async ({ lent, ...key }, ctx) =>
				self.tx((tx) => {
					tx.update(rows, key, { lent });

					return null;
				}, ctx),
			keep: async ({ person, template, lent }, ctx) =>
				self.tx(async (tx) => {
					const { items } = await tx.page(rows, of({ person }), KEPT_MAX);
					const id = items.find((each) => each.template.name === template.name)?.id;

					if (id === undefined && items.length === KEPT_MAX) {
						throw invalid("args", `You keep ${String(KEPT_MAX)} templates already. Remove one first.`);
					}

					tx.put(rows, { person, id: id ?? uuidv7(), template, lent });

					return null;
				}, ctx),
			drop: async (key, ctx) =>
				self.tx((tx) => {
					tx.delete(rows, key);

					return null;
				}, ctx),
		};
	});
}
