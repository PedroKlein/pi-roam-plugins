// The todo lists on the server, one a person.
import {
	allow,
	and,
	bool,
	type Context,
	constant,
	deny,
	EpochMs,
	epochNow,
	epochPlus,
	eq,
	type FacetHost,
	invalid,
	lt,
	method,
	nul,
	obj,
	opt,
	PersonId,
	type PiRoamPrincipal,
	queries,
	query,
	SessionId,
	str,
	type Tx,
	union,
} from "@earendil-works/pi-roam/v1";
import { Todos } from "../contract.ts";
import { adhdPlugin } from "../plugin.ts";

const OPEN_MAX = 500;
/** Open ones, and those done in a week, before some no longer show. */
const SHOWN_MAX = 1000;
const WEEK_MS = 7 * 24 * 3_600_000;

const Said = { text: str(), session: opt(SessionId), sessionName: opt(str()) };
const State = { now: bool(), addedAt: EpochMs, doneAt: opt(EpochMs) };
const Key = { person: PersonId, id: str() };

const Rows = adhdPlugin.table("todos", {
	version: 1,
	columns: { ...Key, ...Said, ...State },
	key: ["person", "id"],
});

const TodoStore = adhdPlugin.local("todo-store", {
	version: 1,
	params: {},
	members: {
		rows: queries(obj({ id: str(), ...Said, ...State }), { of: obj({ person: PersonId }) }),
		add: method(obj({ ...Key, ...Said })),
		focus: method(obj({ person: PersonId, id: union([str(), nul()]) })),
		finish: method(obj({ ...Key, done: bool() })),
		remove: method(obj(Key)),
	},
});

/** Serves `Todos`: each person has their own. */
export function serveTodos(host: FacetHost<PiRoamPrincipal>): void {
	host.serve(TodoStore, (_params, self) => {
		const rows = self.table(Rows);
		const of = ({ person }: { person: PersonId }) => query(Rows).where((row) => eq(row.person, person));

		const write = async (change: (tx: Tx) => void, ctx: Context): Promise<null> =>
			self.tx(async (tx) => {
				change(tx);

				return Promise.resolve(null);
			}, ctx);

		return {
			rows: self.queries(rows, { map: ({ person: _person, ...todo }) => todo }, { of }),
			add: async (todo, ctx) =>
				self.tx(async (tx) => {
					const { person, id } = todo;

					if ((await tx.get(rows, { person, id })) !== undefined) {
						return null;
					}

					const { items } = await tx.page(rows, of({ person }), SHOWN_MAX);

					if (items.filter(({ doneAt }) => doneAt === undefined).length >= OPEN_MAX) {
						throw invalid("args", `a todo list holds at most ${String(OPEN_MAX)} open todos`);
					}

					tx.put(rows, { ...todo, now: false, addedAt: epochNow() });

					return null;
				}, ctx),
			focus: async ({ person, id }, ctx) =>
				write((tx) => {
					tx.updateWhere(rows, (row) => and(eq(row.person, person), eq(row.now, true)), { now: false });

					if (id !== null) {
						tx.update(rows, { person, id }, { now: true });
					}
				}, ctx),
			finish: async ({ person, id, done }, ctx) =>
				write((tx) => {
					const at = epochNow();
					tx.update(rows, { person, id }, { now: false, doneAt: done ? at : undefined });
					tx.deleteWhere(rows, (row) => and(eq(row.person, person), lt(row.doneAt, weekBefore(at))));
				}, ctx),
			remove: async (key, ctx) =>
				write((tx) => {
					tx.delete(rows, key);
				}, ctx),
		};
	});

	host.serve(
		Todos,
		(_params, _principal, { person }, self) => {
			const store = self.get(TodoStore, {});

			return {
				todos: self.derive([self.liveQuery(store.rows.of, { person }, { first: SHOWN_MAX })], ([{ rows }]) =>
					rows
						.filter(({ doneAt }) => doneAt === undefined || doneAt >= weekBefore(epochNow()))
						.sort((a, b) => b.addedAt - a.addedAt)
						.map(({ id, text, session, sessionName, now, addedAt, doneAt }) => ({
							id,
							text,
							from: session === undefined ? null : { session, name: sessionName ?? "" },
							now,
							addedAt,
							doneAt: doneAt ?? null,
						})),
				),
				add: async ({ id, text, from }, ctx) => {
					const source = from === null ? {} : { session: from.session, sessionName: from.name };

					return store.add({ person, id, text, ...source }, ctx);
				},
				focus: async ({ id }, ctx) => store.focus({ person, id }, ctx),
				finish: async ({ id, done }, ctx) => store.finish({ person, id, done }, ctx),
				remove: async ({ id }, ctx) => store.remove({ person, id }, ctx),
			};
		},
		{
			admit: (_params, principal) =>
				constant(
					principal.kind === "person" ? allow({ person: principal.person }) : deny("a todo list is a person's"),
				),
		},
	);
}

function weekBefore(at: EpochMs): EpochMs {
	return epochPlus(at, -WEEK_MS);
}
