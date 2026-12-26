// The desks on the server, one a person: everything they kept.
import {
	allow,
	and,
	arr,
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
	type JsonValue,
	json,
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
import { SendPart } from "@earendil-works/pi-roam/v1/sessions";
import { Desk, Drawer, Step } from "../contract.ts";
import { adhdPlugin } from "../plugin.ts";

const OPEN_MAX = 500;
/** Open ones, and those done in a week, before some no longer show. */
const SHOWN_MAX = 1000;
const WEEK_MS = 7 * 24 * 3_600_000;

const Key = { person: PersonId, id: str() };
const From = { session: opt(SessionId), sessionName: opt(str()), sessionPlace: opt(str()) };
const State = { now: bool(), day: opt(str()), keptAt: EpochMs, doneAt: opt(EpochMs) };

const Rows = adhdPlugin.table("desk", {
	version: 1,
	columns: {
		...Key,
		...From,
		...State,
		drawer: json(Drawer, { version: 1 }),
		parts: json(arr(SendPart), { version: 1 }),
		steps: json(arr(Step), { version: 1 }),
	},
	key: ["person", "id"],
});

const DeskStore = adhdPlugin.local("desk-store", {
	version: 1,
	params: {},
	members: {
		rows: queries(obj({ id: str(), ...From, ...State, drawer: Drawer, parts: arr(SendPart), steps: arr(Step) }), {
			of: obj({ person: PersonId }),
		}),
		keep: method(obj({ ...Key, ...From, drawer: Drawer, parts: arr(SendPart) })),
		move: method(obj({ ...Key, drawer: Drawer, day: opt(str()) })),
		focus: method(obj({ person: PersonId, id: union([str(), nul()]) })),
		finish: method(obj({ ...Key, done: bool() })),
		plan: method(obj({ ...Key, steps: arr(Step) })),
		remove: method(obj(Key)),
	},
});

type KeptPart = string | (Exclude<SendPart, string> & { readonly subject: JsonValue });

/** Serves `Desk`: each person has their own. */
export function serveDesks(host: FacetHost<PiRoamPrincipal>): void {
	host.serve(DeskStore, (_params, self) => {
		const rows = self.table(Rows);
		const of = ({ person }: { person: PersonId }) => query(Rows).where((row) => eq(row.person, person));

		const write = async (change: (tx: Tx) => void, ctx: Context): Promise<null> =>
			self.tx(async (tx) => {
				change(tx);

				return Promise.resolve(null);
			}, ctx);

		return {
			rows: self.queries(rows, { map: ({ person: _person, ...kept }) => kept }, { of }),
			keep: async (kept, ctx) =>
				self.tx(async (tx) => {
					const { person, id, drawer, session } = kept;

					if ((drawer === "message" || drawer === "note") && session === undefined) {
						throw invalid("args", "a message or a note needs its session");
					}

					if ((await tx.get(rows, { person, id })) !== undefined) {
						return null;
					}

					const { items } = await tx.page(rows, of({ person }), SHOWN_MAX);

					if (items.filter(({ doneAt }) => doneAt === undefined).length >= OPEN_MAX) {
						throw invalid("args", `a desk holds at most ${String(OPEN_MAX)} things`);
					}

					tx.put(rows, { ...kept, steps: [], now: false, keptAt: epochNow() });

					return null;
				}, ctx),
			move: async ({ person, id, drawer, day }, ctx) =>
				self.tx(async (tx) => {
					const kept = await tx.get(rows, { person, id });

					if (kept === undefined) {
						return null;
					}

					if ((drawer === "message" || drawer === "note") && kept.session === undefined) {
						throw invalid("args", "it came from no session");
					}

					tx.update(rows, { person, id }, { drawer, day, now: false, doneAt: undefined });

					return null;
				}, ctx),
			focus: async ({ person, id }, ctx) =>
				write((tx) => {
					tx.updateWhere(rows, (row) => and(eq(row.person, person), eq(row.now, true)), { now: false });

					if (id !== null) {
						tx.update(rows, { person, id }, { drawer: "todo", now: true, day: undefined });
					}
				}, ctx),
			finish: async ({ person, id, done }, ctx) =>
				write((tx) => {
					const at = epochNow();
					tx.update(rows, { person, id }, { now: false, doneAt: done ? at : undefined });
					tx.deleteWhere(rows, (row) => and(eq(row.person, person), lt(row.doneAt, weekBefore(at))));
				}, ctx),
			plan: async ({ person, id, steps }, ctx) =>
				write((tx) => {
					tx.update(rows, { person, id }, { steps });
				}, ctx),
			remove: async (key, ctx) =>
				write((tx) => {
					tx.delete(rows, key);
				}, ctx),
		};
	});

	host.serve(
		Desk,
		(_params, _principal, { person }, self) => {
			const store = self.get(DeskStore, {});

			return {
				kept: self.derive([self.liveQuery(store.rows.of, { person }, { first: SHOWN_MAX })], ([{ rows }]) =>
					rows
						.filter(({ doneAt }) => doneAt === undefined || doneAt >= weekBefore(epochNow()))
						.sort((a, b) => a.keptAt - b.keptAt)
						.map(({ session, sessionName, sessionPlace, day, doneAt, parts, ...kept }) => ({
							...kept,
							parts: parts as KeptPart[],
							from:
								session === undefined ? null : { session, name: sessionName ?? "", place: sessionPlace ?? "" },
							day: day ?? null,
							doneAt: doneAt ?? null,
						})),
				),
				keep: async ({ from, ...kept }, ctx) => {
					const source =
						from === null ? {} : { session: from.session, sessionName: from.name, sessionPlace: from.place };

					return store.keep({ person, ...kept, ...source }, ctx);
				},
				move: async ({ id, drawer, day }, ctx) =>
					store.move({ person, id, drawer, ...(day === null ? {} : { day }) }, ctx),
				focus: async ({ id }, ctx) => store.focus({ person, id }, ctx),
				finish: async ({ id, done }, ctx) => store.finish({ person, id, done }, ctx),
				plan: async ({ id, steps }, ctx) => store.plan({ person, id, steps }, ctx),
				remove: async ({ id }, ctx) => store.remove({ person, id }, ctx),
			};
		},
		{
			admit: (_params, principal) =>
				constant(principal.kind === "person" ? allow({ person: principal.person }) : deny("a desk is a person's")),
		},
	);
}

function weekBefore(at: EpochMs): EpochMs {
	return epochPlus(at, -WEEK_MS);
}
