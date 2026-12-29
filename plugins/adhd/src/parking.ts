// The parked sessions on the server, each person's own: what a focus put aside, and the notes that bring them back.
import {
	allow,
	and,
	type Context,
	constant,
	deny,
	EpochMs,
	epochNow,
	epochOf,
	eq,
	type FacetHost,
	invalid,
	method,
	NO_TIME,
	obj,
	opt,
	PersonId,
	type PiRoamPrincipal,
	queries,
	query,
	SessionId,
	str,
	type Tx,
} from "@earendil-works/pi-roam/v1";
import { Parking } from "../contract.ts";
import { adhdPlugin } from "../plugin.ts";

const PARKED_MAX = 50;

const Key = { person: PersonId, session: SessionId };

const Note = {
	name: str(),
	parkedAt: EpochMs,
	wanted: opt(str()),
	stands: opt(str()),
	upTo: EpochMs,
	words: str(),
};

const Rows = adhdPlugin.table("parked", { version: 1, columns: { ...Key, ...Note }, key: ["person", "session"] });

const ParkingStore = adhdPlugin.local("parking-store", {
	version: 1,
	params: {},
	members: {
		rows: queries(obj({ session: SessionId, ...Note }), { of: obj({ person: PersonId }) }),
		park: method(obj({ ...Key, name: str(), at: EpochMs })),
		tell: method(obj({ ...Key, wanted: str(), stands: str(), upTo: EpochMs })),
		say: method(obj({ ...Key, words: str() })),
		take: method(obj(Key)),
	},
});

/** Serves `Parking`: each person has their own. */
export function serveParking(host: FacetHost<PiRoamPrincipal>): void {
	host.serve(ParkingStore, (_params, self) => {
		const rows = self.table(Rows);
		const of = ({ person }: { person: PersonId }) => query(Rows).where((row) => eq(row.person, person));

		const write = async (change: (tx: Tx) => void, ctx: Context): Promise<null> =>
			self.tx(async (tx) => {
				change(tx);

				return Promise.resolve(null);
			}, ctx);

		return {
			rows: self.queries(rows, { map: ({ person: _person, ...note }) => note }, { of }),
			park: async ({ person, session, name, at }, ctx) =>
				self.tx(async (tx) => {
					if ((await tx.get(rows, { person, session })) !== undefined) {
						tx.update(rows, { person, session }, { name });

						return null;
					}

					if ((await tx.page(rows, of({ person }), PARKED_MAX)).items.length >= PARKED_MAX) {
						throw invalid("args", `at most ${String(PARKED_MAX)} sessions can be parked`);
					}

					tx.put(rows, { person, session, name, parkedAt: at, upTo: NO_TIME, words: "" });

					return null;
				}, ctx),
			tell: async ({ person, session, ...standing }, ctx) =>
				write((tx) => {
					tx.update(rows, { person, session }, standing);
				}, ctx),
			say: async ({ person, session, words }, ctx) =>
				write((tx) => {
					tx.update(rows, { person, session }, { words });
				}, ctx),
			take: async ({ person, session }, ctx) =>
				write((tx) => {
					tx.deleteWhere(rows, (row) => and(eq(row.person, person), eq(row.session, session)));
				}, ctx),
		};
	});

	host.serve(
		Parking,
		(_params, _principal, { person }, self) => {
			const store = self.get(ParkingStore, {});

			return {
				parked: self.derive([self.liveQuery(store.rows.of, { person }, { first: PARKED_MAX })], ([{ rows }]) =>
					rows
						.map(({ wanted, stands, ...note }) => ({
							...note,
							standing: wanted === undefined || stands === undefined ? null : { wanted, stands },
						}))
						.sort((a, b) => a.parkedAt - b.parkedAt),
				),
				park: async ({ sessions }, ctx) => {
					const now = epochNow();

					// A moment apart, so that they stay in the given order.
					for (const [index, session] of sessions.entries()) {
						await store.park({ person, ...session, at: epochOf(now + index) }, ctx);
					}

					return null;
				},
				tell: async ({ session, standing, upTo }, ctx) => store.tell({ person, session, ...standing, upTo }, ctx),
				say: async ({ session, words }, ctx) => store.say({ person, session, words }, ctx),
				take: async ({ sessions }, ctx) => {
					for (const session of sessions) {
						await store.take({ person, session }, ctx);
					}

					return null;
				},
			};
		},
		{
			admit: (_params, principal) =>
				constant(principal.kind === "person" ? allow({ person: principal.person }) : deny("parking is a person's")),
		},
	);
}
