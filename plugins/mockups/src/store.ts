// Every mockup on the server, one row for each thing on it, so that two people's changes never undo each other. Each
// write is one transaction. It checks no caller: the kind's ticks do.
import {
	and,
	arr,
	bool,
	type Columns,
	type Context,
	epochNow,
	eq,
	type FacetHost,
	int,
	invalid,
	json,
	lt,
	method,
	nul,
	obj,
	opt,
	PersonId,
	type PiRoamPrincipal,
	type Query,
	queries,
	query,
	type RequestId,
	type RowOf,
	type StoreSelf,
	str,
	type Table,
	type Tx,
	union,
	uuidv7,
} from "@earendil-works/pi-roam/v1";
import {
	Ask,
	Author,
	COMMENTS_MAX,
	Comment,
	Drawing,
	Heard,
	MockupId,
	Note,
	Page,
	Part,
	Pick as Picked,
	Place,
	RoundCard,
	RowId,
	Screen,
	ScreenId,
	Sent,
	Spot,
	THREAD_MAX,
	Thread,
	Title,
	Words,
} from "../contract.ts";
import { mockupsPlugin } from "../plugin.ts";
import { edited } from "./edits.ts";
import { sentOf, threadOf } from "./threads.ts";

const SCREENS_MAX = 200;
const NOTES_MAX = 300;
const PAGES_MAX = 30;
const ROWS_MAX = 1000;
const VERSIONS_KEPT = 20;

/** An iPhone's width and height, for a screen that names no size. */
const PHONE = { width: 390, height: 844 };

const Of = obj({ mockup: MockupId });

const Mockups = mockupsPlugin.table("mockups", {
	version: 1,
	columns: { mockup: MockupId, round: int(), run: str(), isNewRun: bool(), heard: json(Heard, { version: 1 }) },
	key: ["mockup"],
});

const Pages = mockupsPlugin.table("pages", {
	version: 1,
	columns: { mockup: MockupId, id: str(), place: int(), data: json(Page, { version: 1 }) },
	key: ["mockup", "id"],
});

const Screens = mockupsPlugin.table("screens", {
	version: 1,
	columns: { mockup: MockupId, id: str(), data: json(Screen, { version: 1 }) },
	key: ["mockup", "id"],
});

const Versions = mockupsPlugin.table("versions", {
	version: 1,
	columns: { mockup: MockupId, screen: str(), version: int(), html: str() },
	key: ["mockup", "screen", "version"],
});

const Comments = mockupsPlugin.table("comments", {
	version: 1,
	columns: { mockup: MockupId, id: str(), data: json(Comment, { version: 1 }) },
	key: ["mockup", "id"],
});

const Notes = mockupsPlugin.table("notes", {
	version: 1,
	columns: { mockup: MockupId, id: str(), data: json(Note, { version: 1 }) },
	key: ["mockup", "id"],
});

const Picks = mockupsPlugin.table("picks", {
	version: 1,
	columns: { mockup: MockupId, page: str(), section: str(), person: str(), data: json(Picked, { version: 1 }) },
	key: ["mockup", "page", "section", "person"],
});

const Cards = mockupsPlugin.table("cards", {
	version: 1,
	columns: { mockup: MockupId, round: int(), card: str() },
	key: ["mockup", "round"],
});

const Asks = mockupsPlugin.table("asks", {
	version: 1,
	columns: { mockup: MockupId, comment: str(), person: PersonId, name: str(), key: str(), request: str<RequestId>() },
	key: ["mockup", "comment", "person"],
});

/** The questions a change made needless. */
const Closed = arr(str<RequestId>());

const of = {
	asks: (mockup: MockupId) => query(Asks).where((row) => eq(row.mockup, mockup)),
	pages: (mockup: MockupId) => query(Pages).where((row) => eq(row.mockup, mockup)),
	screens: (mockup: MockupId) => query(Screens).where((row) => eq(row.mockup, mockup)),
	comments: (mockup: MockupId) => query(Comments).where((row) => eq(row.mockup, mockup)),
	notes: (mockup: MockupId) => query(Notes).where((row) => eq(row.mockup, mockup)),
	picks: (mockup: MockupId) => query(Picks).where((row) => eq(row.mockup, mockup)),
};

/** Every mockup's rows, and every write. */
export const MockupStore = mockupsPlugin.local("store", {
	version: 1,
	params: {},
	members: {
		rounds: queries(obj({ round: int() }), { of: Of }),
		pages: queries(obj({ place: int(), data: Page }), { of: Of }),
		screens: queries(obj({ data: Screen }), { of: Of }),
		notes: queries(obj({ data: Note }), { of: Of }),
		comments: queries(obj({ data: Comment }), { of: Of }),
		picks: queries(obj({ data: Picked }), { of: Of }),
		cards: queries(RoundCard, { of: Of }),
		asks: queries(obj({ comment: str(), ask: Ask }), { of: Of }),
		make: method(Of),
		/** Answers the questions that nobody needs to answer any more, as others here do. */
		drop: method(Of, Closed),
		source: method(
			obj({ mockup: MockupId, screen: ScreenId, version: opt(int()) }),
			obj({ html: str(), version: int() }),
		),
		draw: method(obj({ mockup: MockupId, drawing: Drawing }), Screen),
		faults: method(obj({ mockup: MockupId, screen: ScreenId, version: int(), faults: arr(str()) })),
		removeScreen: method(obj({ mockup: MockupId, screen: ScreenId }), Closed),
		renamePage: method(obj({ mockup: MockupId, page: Title, title: Title })),
		removePage: method(obj({ mockup: MockupId, page: Title }), Closed),
		thread: method(obj({ mockup: MockupId, comment: RowId, last: int(), before: opt(int()) }), Thread),
		comment: method(
			obj({
				mockup: MockupId,
				id: RowId,
				screen: ScreenId,
				part: Part,
				spot: Spot,
				text: Words,
				by: Author,
				asks: opt(arr(Ask)),
			}),
		),
		reply: method(
			obj({
				mockup: MockupId,
				comment: RowId,
				text: Words,
				by: Author,
				asks: opt(arr(Ask)),
			}),
			Closed,
		),
		stopWaiting: method(obj({ mockup: MockupId, comment: RowId, request: opt(str<RequestId>()) }), Closed),
		resolve: method(obj({ mockup: MockupId, comment: RowId, resolved: bool() }), Closed),
		send: method(obj({ mockup: MockupId, comments: arr(RowId) }), arr(Sent)),
		note: method(
			obj({
				mockup: MockupId,
				id: RowId,
				page: opt(RowId),
				section: opt(Title),
				text: opt(Words),
				spot: opt(obj({ x: Place, y: Place })),
				by: Author,
			}),
		),
		removeNote: method(obj({ mockup: MockupId, id: RowId })),
		pick: method(
			obj({ mockup: MockupId, page: RowId, section: Title, screen: union([ScreenId, nul()]), by: Author }),
		),
		leaveCard: method(Of, RoundCard),
		hear: method(obj({ mockup: MockupId, run: str() }), Heard),
	},
});

const tablesOf = (self: Pick<StoreSelf<PiRoamPrincipal>, "table">) => ({
	mockups: self.table(Mockups),
	pages: self.table(Pages),
	screens: self.table(Screens),
	versions: self.table(Versions),
	comments: self.table(Comments),
	notes: self.table(Notes),
	picks: self.table(Picks),
	cards: self.table(Cards),
	asks: self.table(Asks),
});

type Rows = ReturnType<typeof tablesOf>;

/** Serves every mockup's rows. */
export function serveStore(host: FacetHost<PiRoamPrincipal>): void {
	host.serve(MockupStore, (_params, self) => {
		const rows = tablesOf(self);

		const write = async (change: (tx: Tx) => void | Promise<void>, ctx: Context): Promise<null> =>
			self.tx(async (tx) => {
				await change(tx);

				return null;
			}, ctx);

		return {
			rounds: self.queries(
				rows.mockups,
				{ map: ({ round }) => ({ round }), reads: ["round"] },
				{ of: ({ mockup }: { mockup: MockupId }) => query(Mockups).where((row) => eq(row.mockup, mockup)) },
			),
			pages: self.queries(
				rows.pages,
				{ map: ({ place, data: page }) => ({ place, data: page }), reads: ["place", "data"] },
				{ of: ({ mockup }: { mockup: MockupId }) => of.pages(mockup) },
			),
			screens: self.queries(
				rows.screens,
				{ map: ({ data }) => ({ data }), reads: ["data"] },
				{ of: ({ mockup }: { mockup: MockupId }) => of.screens(mockup) },
			),
			notes: self.queries(
				rows.notes,
				{ map: ({ data }) => ({ data }), reads: ["data"] },
				{ of: ({ mockup }: { mockup: MockupId }) => of.notes(mockup) },
			),
			comments: self.queries(
				rows.comments,
				{ map: ({ data }) => ({ data }), reads: ["data"] },
				{ of: ({ mockup }: { mockup: MockupId }) => of.comments(mockup) },
			),
			picks: self.queries(
				rows.picks,
				{ map: ({ data }) => ({ data }), reads: ["data"] },
				{ of: ({ mockup }: { mockup: MockupId }) => of.picks(mockup) },
			),
			cards: self.queries(
				rows.cards,
				{ map: ({ round, card }) => ({ round, card }), reads: ["round", "card"] },
				{ of: ({ mockup }: { mockup: MockupId }) => query(Cards).where((row) => eq(row.mockup, mockup)) },
			),
			asks: self.queries(
				rows.asks,
				{
					map: ({ comment, person, name, key, request }) => ({ comment, ask: { person, name, key, request } }),
					reads: ["comment", "person", "name", "key", "request"],
				},
				{ of: ({ mockup }: { mockup: MockupId }) => of.asks(mockup) },
			),
			make: async ({ mockup }, ctx) =>
				write((tx) => {
					tx.put(rows.mockups, {
						mockup,
						round: 1,
						run: "",
						isNewRun: false,
						heard: { comments: [], picks: [] },
					});
				}, ctx),
			drop: async ({ mockup }, ctx) =>
				self.tx(async (tx) => {
					const closed = await closeAsks(tx, rows, mockup, () => true);
					tx.delete(rows.mockups, { mockup });
					tx.deleteWhere(rows.pages, (row) => eq(row.mockup, mockup));
					tx.deleteWhere(rows.screens, (row) => eq(row.mockup, mockup));
					tx.deleteWhere(rows.versions, (row) => eq(row.mockup, mockup));
					tx.deleteWhere(rows.comments, (row) => eq(row.mockup, mockup));
					tx.deleteWhere(rows.notes, (row) => eq(row.mockup, mockup));
					tx.deleteWhere(rows.picks, (row) => eq(row.mockup, mockup));
					tx.deleteWhere(rows.cards, (row) => eq(row.mockup, mockup));

					return closed;
				}, ctx),
			source: async ({ mockup, screen: id, version }, ctx) =>
				self.tx(async (tx) => {
					const screen = await screenIn(tx, rows, mockup, id);
					const asked = version ?? screen.version;
					const found = await tx.get(rows.versions, { mockup, screen: id, version: asked });

					if (found === undefined) {
						throw invalid("args", `"${id}" has no version ${String(asked)} any more.`);
					}

					return { html: found.html, version: asked };
				}, ctx),
			draw: async ({ mockup, drawing }, ctx) => self.tx(async (tx) => drawn(tx, rows, mockup, drawing), ctx),
			faults: async ({ mockup, screen: id, version, faults }, ctx) =>
				write(async (tx) => {
					const row = await tx.get(rows.screens, { mockup, id });

					if (row?.data.version === version && String(row.data.faults) !== String(faults)) {
						tx.update(rows.screens, { mockup, id }, { data: { ...row.data, faults } });
					}
				}, ctx),
			removeScreen: async ({ mockup, screen }, ctx) =>
				self.tx(async (tx) => {
					await screenIn(tx, rows, mockup, screen);

					return dropScreens(tx, rows, mockup, ({ id }) => id === screen);
				}, ctx),
			renamePage: async ({ mockup, page: old, title }, ctx) =>
				write(async (tx) => {
					const { id, data: page } = await pageIn(tx, rows, mockup, old);
					tx.update(rows.pages, { mockup, id }, { data: { ...page, title } });
				}, ctx),
			removePage: async ({ mockup, page: title }, ctx) =>
				self.tx(async (tx) => {
					const { id } = await pageIn(tx, rows, mockup, title);
					const closed = await dropScreens(tx, rows, mockup, ({ page }) => page === id);

					for (const note of await allOf(tx, rows.notes, of.notes(mockup))) {
						if (note.data.page === id) {
							tx.delete(rows.notes, { mockup, id: note.id });
						}
					}

					tx.delete(rows.pages, { mockup, id });

					return closed;
				}, ctx),
			thread: async ({ mockup, comment, last, before }, ctx) =>
				self.tx(async (tx) => threadOf(await commentIn(tx, rows, mockup, comment), last, before), ctx),
			comment: async ({ mockup, id, screen, part, spot, text, by, asks }, ctx) =>
				write(async (tx) => {
					await screenIn(tx, rows, mockup, screen);

					if ((await tx.get(rows.comments, { mockup, id })) !== undefined) {
						return;
					}

					await room(tx, rows.comments, of.comments(mockup), COMMENTS_MAX, "comments");
					const said = [{ by, text, at: epochNow() }];

					tx.put(rows.comments, {
						mockup,
						id,
						data: { id, screen, part, spot, said, resolved: false, heard: by.agent },
					});

					putAsks(tx, rows, { mockup, comment: id }, asks);
				}, ctx),
			reply: async ({ mockup, comment: id, text, by, asks }, ctx) =>
				self.tx(async (tx) => {
					const comment = await commentIn(tx, rows, mockup, id);

					if (comment.said.length >= THREAD_MAX) {
						throw invalid(
							"args",
							`This thread is full: it holds ${String(THREAD_MAX)} messages. Resolve it and start a new comment.`,
						);
					}

					const said = [...comment.said, { by, text, at: epochNow() }];
					const heard = by.agent && comment.heard;
					tx.update(rows.comments, { mockup, id }, { data: { ...comment, said, resolved: false, heard } });

					const asked = new Set(asks?.map(({ person }) => person));

					const closed = await closeAsks(
						tx,
						rows,
						mockup,
						(ask) => ask.comment === id && (ask.key === by.key || asked.has(ask.person)),
					);

					putAsks(tx, rows, { mockup, comment: id }, asks);

					return closed;
				}, ctx),
			stopWaiting: async ({ mockup, comment, request }, ctx) =>
				self.tx(
					async (tx) =>
						closeAsks(
							tx,
							rows,
							mockup,
							(ask) => ask.comment === comment && (request === undefined || ask.request === request),
						),
					ctx,
				),
			resolve: async ({ mockup, comment: id, resolved }, ctx) =>
				self.tx(async (tx) => {
					const comment = await commentIn(tx, rows, mockup, id);
					tx.update(rows.comments, { mockup, id }, { data: { ...comment, resolved } });

					return resolved ? closeAsks(tx, rows, mockup, (ask) => ask.comment === id) : [];
				}, ctx),
			send: async ({ mockup, comments }, ctx) =>
				self.tx(async (tx) => {
					const sent: Sent[] = [];

					for (const id of new Set(comments)) {
						const comment = (await tx.get(rows.comments, { mockup, id }))?.data;

						if (comment !== undefined && !comment.resolved && !comment.heard) {
							tx.update(rows.comments, { mockup, id }, { data: { ...comment, heard: true } });
							sent.push(sentOf(comment));
						}
					}

					return sent;
				}, ctx),
			note: async ({ mockup, id, by, ...change }, ctx) =>
				write(async (tx) => {
					const before = await tx.get(rows.notes, { mockup, id });

					if (before !== undefined) {
						tx.update(rows.notes, { mockup, id }, { data: { ...before.data, ...change } });

						return;
					}

					const { page, section, text, spot } = change;

					if (page === undefined || section === undefined || text === undefined) {
						throw invalid("args", "This note isn't on the mockup any more.");
					}

					await room(tx, rows.notes, of.notes(mockup), NOTES_MAX, "notes");
					const placed = spot === undefined ? {} : { spot };

					tx.put(rows.notes, {
						mockup,
						id,
						data: { id, page, section, text, by, at: epochNow(), ...placed },
					});
				}, ctx),
			removeNote: async ({ mockup, id }, ctx) =>
				write((tx) => {
					tx.delete(rows.notes, { mockup, id });
				}, ctx),
			pick: async ({ mockup, page, section, screen, by }, ctx) =>
				write((tx) => {
					const key = { mockup, page, section, person: by.key };

					if (screen === null) {
						tx.delete(rows.picks, key);
					} else {
						tx.put(rows.picks, { ...key, data: { page, section, screen, by, heard: false } });
					}
				}, ctx),
			leaveCard: async ({ mockup }, ctx) =>
				self.tx(async (tx) => {
					const left = { round: (await tx.get(rows.mockups, { mockup }))?.round ?? 1, card: uuidv7() };
					tx.put(rows.cards, { mockup, ...left });

					return left;
				}, ctx),
			hear: async ({ mockup, run }, ctx) => self.tx(async (tx) => heardBy(tx, rows, mockup, run), ctx),
		};
	});
}

async function drawn(tx: Tx, rows: Rows, mockup: MockupId, drawing: Drawing): Promise<Screen> {
	const { screen: id, title, page, section, option, width, height, look, before } = drawing;
	const old = (await tx.get(rows.screens, { mockup, id }))?.data;
	const others = await allOf(tx, rows.screens, of.screens(mockup));

	if (old === undefined && others.length >= SCREENS_MAX) {
		throw invalid("args", `A mockup holds at most ${String(SCREENS_MAX)} screens.`);
	}

	if (old === undefined && title === undefined) {
		throw invalid("args", `There is no screen "${id}" yet: a new one needs a \`title\`.`);
	}

	const html = await htmlOf(tx, rows, mockup, drawing, old);
	const round = await roundOf(tx, rows, mockup);
	const version = html === undefined ? (old?.version ?? 1) : (old?.version ?? 0) + 1;
	const on = page === undefined && old !== undefined ? old.page : (await pageFor(tx, rows, mockup, page)).id;
	const row = section ?? old?.section ?? title ?? id;
	const isFirstThisRound = old !== undefined && html !== undefined && old.round < round;
	const earlier = isFirstThisRound ? old.version : old?.earlier;
	const letter = option ?? old?.option;
	const isDrawnAnew = [html, width, height, look].some((each) => each !== undefined);

	const screen: Screen = {
		id,
		page: on,
		section: row,
		title: titleOf(title ?? old?.title ?? id, letter),
		...(letter === undefined ? {} : { option: letter }),
		width: width ?? old?.width ?? PHONE.width,
		height: height ?? old?.height ?? PHONE.height,
		look: look ?? old?.look ?? "plain",
		version,
		round: html === undefined ? (old?.round ?? round) : round,
		madeRound: old?.madeRound ?? round,
		...(earlier === undefined ? {} : { earlier }),
		place: placeOf(
			others.map(({ data }) => data).filter((each) => each.id !== id),
			{ page: on, section: row, before, old },
		),
		faults: isDrawnAnew ? [] : (old?.faults ?? []),
	};

	tx.put(rows.screens, { mockup, id, data: screen });

	if (html !== undefined) {
		tx.put(rows.versions, { mockup, screen: id, version, html });

		tx.deleteWhere(rows.versions, (each) =>
			and(eq(each.mockup, mockup), eq(each.screen, id), lt(each.version, version - VERSIONS_KEPT)),
		);
	}

	return screen;
}

/** The title without the option's letter in front, which the page shows itself. */
function titleOf(title: string, option = ""): string {
	const [letter = "", ...rest] = title.replace(/^option\s+/iu, "").split(/\s*[·:.)|–—-]\s+/u);
	const start = title.indexOf(rest[0] ?? "", letter.length + 1);

	return letter.toLowerCase() === option.toLowerCase() && rest.length > 0 ? title.slice(start) : title;
}

/** The HTML to keep as a new version; none when only the screen's words or size change. */
async function htmlOf(
	tx: Tx,
	rows: Rows,
	mockup: MockupId,
	{ screen: id, html, edits }: Drawing,
	old: Screen | undefined,
): Promise<string | undefined> {
	if (html !== undefined && edits !== undefined) {
		throw invalid("args", "Give `html` or `edits`, not both.");
	}

	if (old === undefined) {
		if (html === undefined) {
			throw invalid("args", `There is no screen "${id}" yet: a new one needs its \`html\`.`);
		}

		return html;
	}

	if (edits === undefined) {
		return html;
	}

	const now = await tx.get(rows.versions, { mockup, screen: id, version: old.version });

	return edited(now?.html ?? "", edits);
}

function placeOf(
	others: readonly Screen[],
	to: {
		readonly page: string;
		readonly section: string;
		readonly before: string | undefined;
		readonly old: Screen | undefined;
	},
): number {
	const { page, section, before, old } = to;
	const places = others.map(({ place }) => place);
	const last = Math.max(0, ...places) + 1;

	if (before === undefined) {
		return old?.page === page && old.section === section ? old.place : last;
	}

	const next = others.find((each) => each.id === before);

	if (next?.page !== page || next.section !== section) {
		throw invalid("args", `"${before}" isn't in the section "${section}" of that page.`);
	}

	return (Math.max(next.place - 1, ...places.filter((place) => place < next.place)) + next.place) / 2;
}

/** The round a drawing belongs to: a new one with the first drawing of a run that heard people. */
async function roundOf(tx: Tx, rows: Rows, mockup: MockupId): Promise<number> {
	const row = await tx.get(rows.mockups, { mockup });

	if (row === undefined) {
		throw invalid("args", "This mockup isn't there any more.");
	}

	if (!row.isNewRun) {
		return row.round;
	}

	const round = row.round + 1;
	tx.update(rows.mockups, { mockup }, { round, isNewRun: false });

	return round;
}

async function heardBy(tx: Tx, rows: Rows, mockup: MockupId, run: string): Promise<Heard> {
	const row = await tx.get(rows.mockups, { mockup });

	if (row === undefined || row.run === run) {
		return row?.heard ?? { comments: [], picks: [] };
	}

	const comments: Comment[] = [];

	for (const { data } of await allOf(tx, rows.comments, of.comments(mockup))) {
		if (data.heard && !data.resolved && data.said.at(-1)?.by.agent !== true) {
			comments.push({ ...data, said: data.said.slice(0, 1) });
		}
	}

	const picks: Picked[] = [];

	for (const { page, section, person, data } of await allOf(tx, rows.picks, of.picks(mockup))) {
		picks.push({ ...data, heard: true });

		if (!data.heard) {
			tx.update(rows.picks, { mockup, page, section, person }, { data: { ...data, heard: true } });
		}
	}

	const heard = { comments, picks };
	const isEmpty = (await allOf(tx, rows.screens, of.screens(mockup))).length === 0;
	tx.update(rows.mockups, { mockup }, { run, heard, isNewRun: !isEmpty });

	return heard;
}

async function pageFor(tx: Tx, rows: Rows, mockup: MockupId, title: string | undefined): Promise<{ id: string }> {
	const pages = (await allOf(tx, rows.pages, of.pages(mockup))).toSorted((a, b) => a.place - b.place);
	const found = title === undefined ? pages[0] : pages.find(({ data }) => data.title === title);

	if (found !== undefined) {
		return found;
	}

	if (pages.length >= PAGES_MAX) {
		throw invalid("args", `A mockup holds at most ${String(PAGES_MAX)} pages.`);
	}

	const id = uuidv7();
	tx.put(rows.pages, { mockup, id, place: (pages.at(-1)?.place ?? 0) + 1, data: { id, title: title ?? "Page 1" } });

	return { id };
}

async function pageIn(tx: Tx, rows: Rows, mockup: MockupId, title: string): Promise<{ id: string; data: Page }> {
	const pages = await allOf(tx, rows.pages, of.pages(mockup));
	const page = pages.find(({ data }) => data.title === title);

	if (page === undefined) {
		const titles = pages.map(({ data }) => `"${data.title}"`).join(", ");

		throw invalid("args", `There is no page "${title}". The pages are: ${titles}.`);
	}

	return page;
}

async function screenIn(tx: Tx, rows: Rows, mockup: MockupId, id: string): Promise<Screen> {
	const row = await tx.get(rows.screens, { mockup, id });

	if (row === undefined) {
		throw invalid("args", `There is no screen "${id}" on this mockup.`);
	}

	return row.data;
}

async function commentIn(tx: Tx, rows: Rows, mockup: MockupId, id: string): Promise<Comment> {
	const row = await tx.get(rows.comments, { mockup, id });

	if (row === undefined) {
		throw invalid("args", `There is no comment "${id}" on this mockup.`);
	}

	return row.data;
}

function putAsks(
	tx: Tx,
	rows: Rows,
	on: { readonly mockup: MockupId; readonly comment: string },
	asks: readonly Ask[] = [],
): void {
	for (const ask of asks) {
		tx.put(rows.asks, { ...on, ...ask });
	}
}

/** Stops waiting for some answers; the questions to take out of people's Inboxes. */
async function closeAsks(
	tx: Tx,
	rows: Rows,
	mockup: MockupId,
	isOver: (ask: Ask & { readonly comment: string }) => boolean,
): Promise<RequestId[]> {
	const over = (await allOf(tx, rows.asks, of.asks(mockup))).filter(isOver);

	for (const { comment, person } of over) {
		tx.delete(rows.asks, { mockup, comment, person });
	}

	return over.map(({ request }) => request);
}

/** Removes screens with their versions, comments and picks. */
async function dropScreens(
	tx: Tx,
	rows: Rows,
	mockup: MockupId,
	isGone: (screen: Screen) => boolean,
): Promise<RequestId[]> {
	const gone = new Set<string>();
	const dropped = new Set<string>();

	for (const { id, data } of await allOf(tx, rows.screens, of.screens(mockup))) {
		if (isGone(data)) {
			gone.add(id);
			tx.delete(rows.screens, { mockup, id });
			tx.deleteWhere(rows.versions, (row) => and(eq(row.mockup, mockup), eq(row.screen, id)));
		}
	}

	for (const { id, data } of await allOf(tx, rows.comments, of.comments(mockup))) {
		if (gone.has(data.screen)) {
			dropped.add(id);
			tx.delete(rows.comments, { mockup, id });
		}
	}

	for (const { page, section, person, data } of await allOf(tx, rows.picks, of.picks(mockup))) {
		if (gone.has(data.screen)) {
			tx.delete(rows.picks, { mockup, page, section, person });
		}
	}

	return closeAsks(tx, rows, mockup, ({ comment }) => dropped.has(comment));
}

async function allOf<C extends Columns, K extends readonly string[]>(
	tx: Tx,
	table: Table<C, K>,
	rows: Query<C, K>,
): Promise<readonly RowOf<C>[]> {
	return (await tx.page(table, rows, ROWS_MAX)).items;
}

async function room<C extends Columns, K extends readonly string[]>(
	tx: Tx,
	table: Table<C, K>,
	rows: Query<C, K>,
	max: number,
	name: string,
): Promise<void> {
	if ((await allOf(tx, table, rows)).length >= max) {
		throw invalid("args", `A mockup holds at most ${String(max)} ${name}.`);
	}
}
