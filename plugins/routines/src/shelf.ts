// The templates each person keeps.
import {
	eq,
	type FacetHost,
	invalid,
	json,
	method,
	obj,
	PersonId,
	type PiRoamPrincipal,
	queries,
	query,
	str,
	uuidv7,
} from "@earendil-works/pi-roam/v1";
import { Kept, Template } from "../contract.ts";
import { routinesPlugin } from "../plugin.ts";

const KEPT_MAX = 100;
const Key = { person: PersonId, id: str() };

const Rows = routinesPlugin.table("templates", {
	version: 1,
	columns: { ...Key, template: json(Template, { version: 1 }) },
	key: ["person", "id"],
});

/** Holds everyone's templates. */
export const Shelf = routinesPlugin.local("shelf", {
	version: 1,
	params: {},
	members: {
		kept: queries(Kept, { of: obj({ person: PersonId }) }),
		keep: method(obj({ person: PersonId, template: Template })),
		drop: method(obj(Key)),
	},
});

/** Serves the shelf. */
export function serveShelf(host: FacetHost<PiRoamPrincipal>): void {
	host.serve(Shelf, (_params, self) => {
		const rows = self.table(Rows);
		const of = ({ person }: { person: PersonId }) => query(Rows).where((row) => eq(row.person, person));

		return {
			kept: self.queries(rows, { map: ({ id, template }) => ({ id, template }) }, { of }),
			keep: async ({ person, template }, ctx) =>
				self.tx(async (tx) => {
					const { items } = await tx.page(rows, of({ person }), KEPT_MAX);
					const id = items.find((each) => each.template.name === template.name)?.id;

					if (id === undefined && items.length === KEPT_MAX) {
						throw invalid("args", `You keep ${String(KEPT_MAX)} templates already. Remove one first.`);
					}

					tx.put(rows, { person, id: id ?? uuidv7(), template });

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
