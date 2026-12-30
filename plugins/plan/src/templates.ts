// The templates people saved, on the server: one shelf for the whole Pi.
import {
	allow,
	and,
	constant,
	deny,
	EpochMs,
	epochNow,
	eq,
	type FacetHost,
	forbidden,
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
import { Template, Templates } from "../contract.ts";
import { planPlugin } from "../plugin.ts";
import { checked, newSteps } from "./edits.ts";

const KEPT_MAX = 200;

const Row = { id: str(), person: PersonId, title: str(), keptAt: EpochMs };

const Rows = planPlugin.table("templates", {
	version: 1,
	columns: { ...Row, template: json(Template, { version: 1 }) },
	key: ["id"],
});

const Shelf = planPlugin.local("template-shelf", {
	version: 1,
	params: {},
	members: {
		rows: queries(obj({ ...Row, template: Template }), { all: obj({}) }),
		keep: method(obj({ person: PersonId, template: Template })),
		remove: method(obj({ person: PersonId, id: str() })),
	},
});

export function serveTemplates(host: FacetHost<PiRoamPrincipal>): void {
	host.serve(Shelf, (_params, self) => {
		const rows = self.table(Rows);

		return {
			rows: self.queries(rows, { map: (row) => row }, { all: (_all: object) => query(Rows) }),
			keep: async ({ person, template }, ctx) =>
				self.tx(async (tx) => {
					const { title } = template;
					const { items } = await tx.page(rows, query(Rows), KEPT_MAX);
					const same = items.find((row) => row.person === person && row.title === title);

					if (same === undefined && items.length >= KEPT_MAX) {
						throw invalid("args", `This Pi holds at most ${String(KEPT_MAX)} templates. Remove one first.`);
					}

					tx.put(rows, { id: same?.id ?? uuidv7(), person, title, template, keptAt: epochNow() });

					return null;
				}, ctx),
			remove: async ({ person, id }, ctx) =>
				self.tx(async (tx) => {
					tx.deleteWhere(rows, (row) => and(eq(row.id, id), eq(row.person, person)));

					return Promise.resolve(null);
				}, ctx),
		};
	});

	host.serve(
		Templates,
		(_params, _principal, { person }, self) => {
			const shelf = self.get(Shelf, {});

			const asPerson = () => {
				if (person === undefined) {
					throw forbidden("Only people save and remove templates.");
				}

				return person;
			};

			return {
				kept: self.derive([self.liveQuery(shelf.rows.all, {}, { first: KEPT_MAX })], ([{ rows }]) =>
					rows
						.toSorted((a, b) => a.keptAt - b.keptAt)
						.map(({ id, template, person: by }) => ({ id, template, mine: by === person })),
				),
				keep: async (template, ctx) => {
					checked(
						newSteps(
							template.steps.map(({ agents: _agents, ...step }) => step),
							new Map(),
						),
					);

					return shelf.keep({ person: asPerson(), template }, ctx);
				},
				remove: async ({ id }, ctx) => shelf.remove({ person: asPerson(), id }, ctx),
			};
		},
		{
			admit: (_params, principal) => {
				if (principal.kind === "person") {
					return constant(allow({ person: principal.person }));
				}

				return constant(
					principal.kind === "worker" ? allow({}) : deny("Templates are for people and their agents."),
				);
			},
		},
	);
}
