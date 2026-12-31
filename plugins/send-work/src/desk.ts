// What each person sent: finds the place, starts the session as that person, and takes it back or moves it when asked.
import {
	allow,
	and,
	arr,
	BACKGROUND_CONTEXT,
	bool,
	type Context,
	constant,
	contribute,
	deny,
	EpochMs,
	epochNow,
	epochPlus,
	eq,
	type FacetHost,
	invalid,
	json,
	lt,
	method,
	nul,
	obj,
	oneOf,
	opt,
	PersonId,
	type PiRoamPrincipal,
	queries,
	query,
	reportError,
	SessionId,
	type Static,
	str,
	union,
	untilAborted,
} from "@earendil-works/pi-roam/v1";
import { ServerRuntime } from "@earendil-works/pi-roam/v1/server";
import { SessionRemoved } from "@earendil-works/pi-roam/v1/server/sessions";
import { PlaceNotes } from "../contract.server.ts";
import { Desk, Destination, Found, Option, type Sent } from "../contract.ts";
import { sendWorkPlugin } from "../plugin.ts";
import { answered, named, optionOf, questionOf, SYSTEM } from "./finding.ts";
import type { Root } from "./people.ts";
import { type KnownPlace, openSessions, placesOf } from "./places.ts";
import { moveSession, removeSession, startSession, tellSession } from "./session.ts";
import { TemporaryStore } from "./temporary.ts";

const SHOWN_MAX = 100;
const LEFT_MAX = 1000;
const SWEEP_MS = 10 * 60_000;
const WEEK_MS = 7 * 24 * 3_600_000;

const State = oneOf("finding", "asks", "sent", "failed");

const Columns = {
	person: PersonId,
	id: str(),
	text: str(),
	at: EpochMs,
	session: opt(SessionId),
	fresh: bool(),
	problem: str(),
};

const Rows = sendWorkPlugin.table("sent", {
	version: 1,
	columns: {
		...Columns,
		state: json(State, { version: 1 }),
		to: json(union([Option, nul()]), { version: 1 }),
		options: json(arr(Option), { version: 1 }),
	},
	key: ["person", "id"],
});

const Row = obj({ ...Columns, state: State, to: union([Option, nul()]), options: arr(Option) });

type Row = Static<typeof Row>;

const Key = { person: PersonId, id: str() };

/** Everyone's work, for the page and the Mac's box alike. */
export const Office = sendWorkPlugin.local("office", {
	version: 1,
	params: {},
	members: {
		rows: queries(Row, { of: obj({ person: PersonId }) }),
		places: method(obj({ person: PersonId }), arr(Option)),
		find: method(obj({ person: PersonId, text: str() }), Found),
		send: method(obj({ ...Key, text: str(), to: union([Destination, nul()]) })),
		move: method(obj({ ...Key, to: Destination })),
		undo: method(obj(Key), str()),
		/** Goes on with what a restart cut off. */
		resume: method(),
		/** Its session is gone. */
		forget: method(obj({ session: SessionId })),
	},
});

export function serveDesks(host: FacetHost<PiRoamPrincipal>): void {
	host.serve(PlaceNotes, { compose: (table) => table.map(({ value }) => value) });

	host.serve(Office, (_params, self) => {
		const rows = self.table(Rows);
		const of = ({ person }: { person: PersonId }) => query(Rows).where((row) => eq(row.person, person));
		const runtime = self.registry(ServerRuntime);
		const sources = self.registry(PlaceNotes);
		const temporary = self.get(TemporaryStore, {});

		const rowOf = async (key: { person: PersonId; id: string }, ctx: Context) =>
			self.tx(async (tx) => tx.get(rows, key), ctx);

		/** Changes a row unless the person took it back meanwhile; whether it is still there. */
		const change = async (key: { person: PersonId; id: string }, next: Partial<Row>, ctx: Context) =>
			self.tx(async (tx) => {
				if ((await tx.get(rows, key)) === undefined) {
					return false;
				}

				tx.update(rows, key, next);

				return true;
			}, ctx);

		const known = async (person: PersonId, ctx: Root): Promise<readonly KnownPlace[]> =>
			placesOf(person, sources.value, runtime.value.host, ctx);

		const find = async (person: PersonId, text: string, ctx: Root): Promise<Found> => {
			const places = await known(person, ctx);
			const [first, ...more] = named(text, places);

			if (first !== undefined) {
				return { sure: more.length === 0, options: [first, ...more], problem: "" };
			}

			if (places.length === 0) {
				return { sure: false, options: [], problem: "" };
			}

			const { answer, error } = await temporary.ask({ person, system: SYSTEM, text: questionOf(text, places) }, ctx);

			return { ...answered(answer, places), problem: error };
		};

		const options = async (person: PersonId, ctx: Root): Promise<readonly Option[]> => {
			const places = await known(person, ctx);
			const { finder } = await temporary.home({ person }, ctx);
			const open = await openSessions(person, runtime.value.host, ctx);

			return [
				...places.flatMap((place) => ["", ...place.repos].map((repo) => optionOf(place, repo, { kind: "chosen" }))),
				...open.filter(({ to }) => to.kind !== "session" || to.session !== finder),
			];
		};

		const optionFor = async (person: PersonId, to: Destination, ctx: Root): Promise<Option> => {
			if (to.kind === "temporary") {
				return { to, name: "", path: "", reason: { kind: "chosen" } };
			}

			const wanted = JSON.stringify(to);
			const found = (await options(person, ctx)).find((each) => JSON.stringify(each.to) === wanted);

			if (found === undefined) {
				throw invalid("args", "That place is gone.");
			}

			return found;
		};

		/** Starts or goes on in the session at `to` with the text of `row`. */
		const deliver = async ({ person, id, text, session: made }: Row, to: Option, ctx: Root): Promise<void> => {
			const key = { person, id };
			const { host: server } = runtime.value;
			const fresh = to.to.kind !== "session";

			const session =
				to.to.kind === "session"
					? to.to.session
					: (made ??
						(await startSession(person, { ...(await spotOf(person, to.to, ctx)), name: text }, server, ctx)));

			if (!(await change(key, { to, session, fresh, options: [] }, ctx))) {
				if (fresh) {
					await removeSession(person, session, server, ctx);
				}

				return;
			}

			await tellSession(person, session, text, id, server, ctx);
			await change(key, { state: "sent", problem: "" }, ctx);
		};

		const spotOf = async (person: PersonId, to: Exclude<Destination, { kind: "session" }>, ctx: Root) => {
			if (to.kind === "temporary") {
				return { workspace: (await temporary.home({ person }, ctx)).workspace, folder: "" };
			}

			const place = (await known(person, ctx)).find(({ workspace }) => workspace === to.workspace);

			return { workspace: to.workspace, folder: place?.folders.get(to.repo) ?? "" };
		};

		/** Does what a new row waits for, whoever asked and whether they are still there. */
		const settle = (key: { person: PersonId; id: string }) => {
			runtime.value.host
				.root(async (ctx) => {
					const row = await rowOf(key, ctx);

					if (row?.state !== "finding") {
						return;
					}

					try {
						if (row.to !== null) {
							await deliver(row, row.to, ctx);

							return;
						}

						const { sure, options: found, problem } = await find(row.person, row.text, ctx);
						const [first] = found;

						if (sure && first !== undefined) {
							await deliver(row, first, ctx);
						} else {
							await change(key, { state: "asks", options: [...found], problem }, ctx);
						}
					} catch (error) {
						reportError("send-work: sending", error, ctx);
						await change(key, { state: "failed", problem: wordsOf(error) }, ctx);
					}
				}, BACKGROUND_CONTEXT)
				.catch((error: unknown) => {
					reportError("send-work: keeping what was sent", error, BACKGROUND_CONTEXT);
				});
		};

		return {
			rows: self.queries(rows, { map: (row) => row }, { of }),
			places: async ({ person }, ctx) => [...(await options(person, ctx))],
			find: async ({ person, text }, ctx) => find(person, text, ctx),
			send: async ({ person, id, text, to }, ctx) => {
				const row = {
					person,
					id,
					text,
					at: epochNow(),
					state: "finding",
					to: to === null ? null : await optionFor(person, to, ctx),
					options: [],
					fresh: false,
					problem: "",
				} as const;

				await self.tx(async (tx) => {
					if ((await tx.get(rows, { person, id })) === undefined) {
						tx.deleteWhere(rows, (each) =>
							and(eq(each.person, person), lt(each.at, epochPlus(row.at, -WEEK_MS))),
						);

						tx.put(rows, { ...row, options: [] });
					}
				}, ctx);

				settle({ person, id });

				return null;
			},
			move: async ({ person, id, to }, ctx) => {
				const row = await rowOf({ person, id }, ctx);

				if (row === undefined) {
					throw invalid("args", "That was taken back.");
				}

				const option = await optionFor(person, to, ctx);

				if (row.state !== "sent") {
					await change({ person, id }, { state: "finding", to: option, options: [], problem: "" }, ctx);
					settle({ person, id });

					return null;
				}

				if (row.session === undefined || !row.fresh || to.kind === "session") {
					throw invalid("args", "Only a session that this started can move.");
				}

				await moveSession(person, row.session, await spotOf(person, to, ctx), runtime.value.host, ctx);
				await change({ person, id }, { to: option }, ctx);

				return null;
			},
			undo: async ({ person, id }, ctx) => {
				const row = await self.tx(async (tx) => {
					const found = await tx.get(rows, { person, id });
					tx.delete(rows, { person, id });

					return found;
				}, ctx);

				if (row?.fresh === true && row.session !== undefined) {
					await removeSession(person, row.session, runtime.value.host, ctx);
				}

				return row?.text ?? "";
			},
			resume: async (ctx) => {
				const { items } = await self.tx(async (tx) => tx.page(rows, query(Rows), LEFT_MAX), ctx);
				items.filter(({ state }) => state === "finding").forEach(settle);

				return null;
			},
			forget: async ({ session }, ctx) =>
				self.tx(async (tx) => {
					tx.deleteWhere(rows, (row) => eq(row.session, session));

					return Promise.resolve(null);
				}, ctx),
		};
	});

	contribute(host, sendWorkPlugin.id("keep"), (self) => {
		const office = self.get(Office, {});
		const temporary = self.get(TemporaryStore, {});

		self.contribute(SessionRemoved, async (session, ctx) => {
			await office.forget({ session }, ctx);
		});

		self.onLive(async (ctx) => {
			await office.resume(ctx);

			const sweep = () => {
				temporary.sweep(ctx).catch((error: unknown) => {
					if (ctx.abortSignal?.aborted !== true) {
						reportError("send-work: deleting temporary sessions", error, ctx);
					}
				});
			};

			const timer = setInterval(sweep, SWEEP_MS);
			sweep();

			try {
				await untilAborted(ctx);
			} finally {
				clearInterval(timer);
			}
		});
	});

	host.serve(
		Desk,
		(_params, _principal, { person }, self) => {
			const office = self.get(Office, {});
			const temporary = self.get(TemporaryStore, {});

			return {
				home: async (_args, ctx) => (await temporary.home({ person }, ctx)).workspace,
				sent: self.derive([self.liveQuery(office.rows.of, { person }, { first: SHOWN_MAX })], ([{ rows }]) =>
					rows
						.toSorted((a, b) => b.at - a.at)
						.map(({ person: _person, session, ...row }): Sent => ({ ...row, session: session ?? null })),
				),
				places: async (_args, ctx) => office.places({ person }, ctx),
				find: async ({ text }, ctx) => office.find({ person, text }, ctx),
				send: async (work, ctx) => office.send({ person, ...work }, ctx),
				move: async (work, ctx) => office.move({ person, ...work }, ctx),
				undo: async ({ id }, ctx) => office.undo({ person, id }, ctx),
			};
		},
		{
			admit: (_params, principal) =>
				constant(principal.kind === "person" ? allow({ person: principal.person }) : deny("a person's own")),
		},
	);
}

function wordsOf(error: unknown): string {
	return error instanceof Error ? error.message : String(error);
}
