// The sources of each session on the server: what its agents found, read and cited, and what its people want of them.
import {
	type Admission,
	type AdmitSelf,
	allow,
	arr,
	bool,
	type Caller,
	type Context,
	type Ctx,
	callerKeyOf,
	contribute,
	deny,
	EpochMs,
	epochNow,
	eq,
	type FacetHost,
	forbidden,
	int,
	invalid,
	json,
	method,
	nul,
	obj,
	opt,
	type PiRoamPrincipal,
	queries,
	query,
	SessionId,
	str,
	union,
	type Watchable,
} from "@earendil-works/pi-roam/v1";
import { callerOfPrincipal, givesTo, SessionAccess } from "@earendil-works/pi-roam/v1/server";
import { SessionRemoved } from "@earendil-works/pi-roam/v1/server/sessions";
import { FoundPage, FoundPages, Quote, Result, type Source, Sources } from "../contract.ts";
import { webPlugin } from "../plugin.ts";
import { addressIn, pageOf, shortAddress } from "./address.ts";
import { passageIn } from "./quote.ts";

const SOURCES_MAX = 500;
const QUOTES_MAX = 10;
const OPENING_MAX = 280;

const Facts = {
	url: str(),
	title: str(),
	date: opt(str()),
	number: opt(int()),
	opening: opt(str()),
	readAt: opt(EpochMs),
	asked: opt(str<"added" | "wanted">()),
	dropped: bool(),
};

const Rows = webPlugin.table("sources", {
	version: 1,
	columns: { session: SessionId, id: str(), at: EpochMs, ...Facts, quotes: json(arr(Quote), { version: 1 }) },
	key: ["session", "id"],
});

/** The text of the pages read, apart from their rows, which every page of the session holds. */
const Texts = webPlugin.table("texts", {
	version: 1,
	columns: { session: SessionId, id: str(), text: str() },
	key: ["session", "id"],
});

/** The pages behind one line of the chat. */
const Calls = webPlugin.table("calls", {
	version: 1,
	columns: { session: SessionId, call: str(), pages: json(arr(FoundPage), { version: 1 }) },
	key: ["session", "call"],
});

const Call = obj({ session: SessionId, call: str() });
const Of = obj({ session: SessionId });
const Key = { session: SessionId, id: str() };
const Page = { title: str(), date: opt(str()), text: str() };

/** The sources of every session. It checks no caller. */
export const SourceStore = webPlugin.local("source-store", {
	version: 1,
	params: {},
	members: {
		rows: queries(obj({ id: str(), at: EpochMs, ...Facts, quotes: arr(Quote) }), { of: Of }),
		/** Keeps what a search for `words` found. */
		found: method(obj({ session: SessionId, words: str(), results: arr(Result) })),
		/** Keeps a page that was read. */
		read: method(obj({ session: SessionId, url: str(), ...Page })),
		/** Ends a person's wish for a page that has no text to read. */
		unread: method(obj({ session: SessionId, url: str() })),
		/** What is kept of a page: whether a person dropped it, and its text once read. */
		page: method(obj({ session: SessionId, url: str() }), obj({ dropped: bool(), read: union([obj(Page), nul()]) })),
		cite: method(obj({ session: SessionId, url: str(), quote: str() }), obj({ number: int(), url: str() })),
		pages: queries(obj({ pages: arr(FoundPage) }), { of: Call }),
		keepPages: method(obj({ session: SessionId, call: str(), pages: arr(FoundPage) })),
		add: method(obj({ session: SessionId, text: str() })),
		remove: method(obj(Key)),
		want: method(obj(Key)),
		drop: method(obj({ ...Key, dropped: bool() })),
		clear: method(Of),
	},
});

const NEW = { quotes: [], dropped: false };
/** Marks what a person wants searched for, which is no address. */
const words = (text: string): string => `search: ${text.trim().toLowerCase()}`;

export function serveSources(host: FacetHost<PiRoamPrincipal>): void {
	serveStore(host);

	contribute(host, webPlugin.id("clear"), (self) => {
		self.contribute(SessionRemoved, async (session, ctx) => {
			await (await ctx.get(SourceStore, {})).clear({ session }, ctx);
		});
	});

	host.serve(
		Sources,
		({ session }, principal, _admitted, self) => {
			const store = self.get(SourceStore, {});
			const caller = callerOfPrincipal(principal);

			const access = self.get(SessionAccess, { session, callerKey: callerKeyOf(caller) });

			const asPerson = async (act: () => Promise<null>, ctx: Ctx<PiRoamPrincipal>): Promise<null> => {
				if (!(await mayAsk(session, caller, ctx))) {
					throw forbidden("web: only a person who may send in this session changes its sources");
				}

				return act();
			};

			return {
				sources: self.derive(
					[self.liveQuery(store.rows.of, { session }, { first: SOURCES_MAX * 2 })],
					([{ rows }]) => [...rows].sort((a, b) => a.at - b.at).map(({ at: _at, ...source }): Source => source),
				),
				canChange: self.derive(
					[access.answer],
					([answer]) => caller.kind === "person" && answer?.ticks.includes("send") === true,
				),
				add: async ({ text }, ctx) => asPerson(async () => store.add({ session, text }, ctx), ctx),
				remove: async ({ id }, ctx) => asPerson(async () => store.remove({ session, id }, ctx), ctx),
				want: async ({ id }, ctx) => asPerson(async () => store.want({ session, id }, ctx), ctx),
				drop: async ({ id, dropped }, ctx) => asPerson(async () => store.drop({ session, id, dropped }, ctx), ctx),
				cite: async ({ url, quote }, ctx) => {
					if (caller.kind !== "agent") {
						throw forbidden("web: only an agent cites");
					}

					return store.cite({ session, url, quote }, ctx);
				},
			};
		},
		{ admit: admitPresent },
	);

	host.serve(
		FoundPages,
		({ session, call }, principal, _admitted, self) => {
			const store = self.get(SourceStore, {});

			return {
				pages: self.derive(
					[self.liveQuery(store.pages.of, { session, call }, { first: 1 })],
					([{ rows }]) => rows[0]?.pages ?? [],
				),
				keep: async ({ pages }, ctx) => {
					if (callerOfPrincipal(principal).kind !== "agent") {
						throw forbidden("web: only an agent keeps what it found");
					}

					return store.keepPages({ session, call, pages }, ctx);
				},
			};
		},
		{ admit: admitPresent },
	);
}

function serveStore(host: FacetHost<PiRoamPrincipal>): void {
	host.serve(SourceStore, (_params, self) => {
		const rows = self.table(Rows);
		const texts = self.table(Texts);
		const calls = self.table(Calls);
		const of = ({ session }: { readonly session: SessionId }) => query(Rows).where((row) => eq(row.session, session));

		type Tx = Parameters<Parameters<typeof self.tx>[0]>[0];
		type Change = (tx: Tx) => Promise<void>;

		const write = async (change: Change, ctx: Context): Promise<null> =>
			self.tx(async (tx) => {
				await change(tx);

				return null;
			}, ctx);

		return {
			rows: self.queries(rows, { map: ({ session: _session, ...source }) => source }, { of }),
			found: async ({ session, words: text, results }, ctx) =>
				write(async (tx) => {
					const at = epochNow();
					tx.delete(rows, { session, id: words(text) });

					for (const { title, url, date } of results) {
						const id = pageOf(url);

						if ((await tx.get(rows, { session, id })) === undefined) {
							tx.put(rows, { ...NEW, session, id, at, url, title, date });
						}
					}

					const { items } = await tx.page(rows, of({ session }), SOURCES_MAX * 2);

					const old = items
						.filter(({ readAt, asked, dropped }) => readAt === undefined && asked === undefined && !dropped)
						.sort((a, b) => a.at - b.at)
						.slice(0, Math.max(0, items.length - SOURCES_MAX));

					for (const { id } of old) {
						tx.delete(rows, { session, id });
					}
				}, ctx),
			read: async ({ session, url, title, date, text }, ctx) =>
				write(async (tx) => {
					const id = pageOf(url);
					const row = await tx.get(rows, { session, id });

					tx.put(rows, {
						...NEW,
						at: epochNow(),
						...row,
						session,
						id,
						url,
						title: title === "" ? titleOf(row?.title, url) : title,
						date: date ?? row?.date,
						opening: openingOf(text, title),
						readAt: epochNow(),
						asked: undefined,
					});

					tx.put(texts, { session, id, text });
				}, ctx),
			unread: async ({ session, url }, ctx) =>
				write(async (tx) => {
					tx.update(rows, { session, id: pageOf(url) }, { asked: undefined });

					return Promise.resolve();
				}, ctx),
			page: async ({ session, url }, ctx) =>
				self.tx(async (tx) => {
					const key = { session, id: pageOf(url) };
					const row = await tx.get(rows, key);
					const kept = await tx.get(texts, key);

					return {
						dropped: row?.dropped === true,
						read:
							row === undefined || kept === undefined
								? null
								: { title: row.title, date: row.date, text: kept.text },
					};
				}, ctx),
			cite: async ({ session, url, quote }, ctx) =>
				self.tx(async (tx) => {
					const key = { session, id: pageOf(url) };
					const row = await tx.get(rows, key);
					const kept = await tx.get(texts, key);

					if (row === undefined || kept === undefined) {
						throw invalid("args", "web: this page wasn't read in this session: read it first");
					}

					if (row.dropped) {
						throw invalid("args", "web: a person dropped this page: don't use it");
					}

					const passage = passageIn(kept.text, quote);

					if (passage === undefined) {
						throw invalid("args", "web: the page doesn't say this word for word: copy the passage from its text");
					}

					const { items } = await tx.page(rows, of({ session }), SOURCES_MAX * 2);
					const number = row.number ?? Math.max(0, ...items.map((item) => item.number ?? 0)) + 1;
					const quotes = [...row.quotes.filter(({ text }) => text !== passage.text), passage].slice(-QUOTES_MAX);
					tx.update(rows, key, { number, quotes });

					return { number, url: row.url };
				}, ctx),
			pages: self.queries(
				calls,
				{ map: ({ pages }) => ({ pages }) },
				{
					of: ({ session, call }) =>
						query(Calls)
							.where((row) => eq(row.session, session))
							.where((row) => eq(row.call, call)),
				},
			),
			keepPages: async (row, ctx) =>
				write(async (tx) => {
					tx.put(calls, row);

					return Promise.resolve();
				}, ctx),
			add: async ({ session, text }, ctx) =>
				write(async (tx) => {
					const url = addressIn(text);
					const id = url === undefined ? words(text) : pageOf(url);
					const row = await tx.get(rows, { session, id });

					tx.put(rows, {
						...NEW,
						url: url ?? "",
						title: url === undefined ? text.trim() : shortAddress(url),
						...row,
						session,
						id,
						at: epochNow(),
						asked: "added",
						dropped: false,
					});
				}, ctx),
			remove: async (key, ctx) =>
				write(async (tx) => {
					const row = await tx.get(rows, key);

					if (row?.asked !== "added") {
						return;
					}

					if (row.readAt === undefined) {
						tx.delete(rows, key);
					} else {
						tx.update(rows, key, { asked: undefined });
					}
				}, ctx),
			want: async (key, ctx) =>
				write(async (tx) => {
					tx.update(rows, key, { asked: "wanted" });

					return Promise.resolve();
				}, ctx),
			drop: async ({ dropped, ...key }, ctx) =>
				write(async (tx) => {
					tx.update(rows, key, { dropped, asked: undefined });

					return Promise.resolve();
				}, ctx),
			clear: async ({ session }, ctx) =>
				write(async (tx) => {
					tx.deleteWhere(rows, (row) => eq(row.session, session));
					tx.deleteWhere(texts, (row) => eq(row.session, session));
					tx.deleteWhere(calls, (row) => eq(row.session, session));

					return Promise.resolve();
				}, ctx),
		};
	});
}

const titleOf = (known: string | undefined, url: string): string =>
	known === undefined || known === "" ? shortAddress(url) : known;

/** How a page's text starts, without its headings. */
function openingOf(text: string, title: string): string {
	const start = text
		.split("\n")
		.filter((line) => line.trim() !== "" && !/^(#|```)/.test(line) && line.trim() !== title)
		.join(" ")
		.replace(/^[-|\s]+/, "")
		.replace(/\s+/g, " ");

	return start.length > OPENING_MAX ? `${start.slice(0, OPENING_MAX).replace(/\s\S*$/, "")}…` : start;
}

async function mayAsk(session: SessionId, caller: Caller, ctx: Ctx<PiRoamPrincipal>): Promise<boolean> {
	if (caller.kind !== "person") {
		return false;
	}

	const { answer } = await ctx.get(SessionAccess, { session, callerKey: callerKeyOf(caller) });

	return answer.value?.ticks.includes("send") === true;
}

const PRESENT: Admission<Record<string, never>> = allow({});
const NOT_HERE: Admission<never> = deny("web: not present in this session");

function admitPresent(
	{ session }: { readonly session: SessionId },
	principal: PiRoamPrincipal,
	self: AdmitSelf,
): Watchable<Admission<Record<string, never>>> {
	const answers = givesTo(self, session, callerOfPrincipal(principal));

	return self.derive([answers], ([given]) => (Object.hasOwn(given, session) ? PRESENT : NOT_HERE));
}
