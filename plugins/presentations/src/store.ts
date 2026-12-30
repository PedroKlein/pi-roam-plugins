// Every deck on the server, one row for each slide, so that two changes never undo each other. Each write is one
// transaction. It checks no caller: the kind's ticks do.
import {
	and,
	arr,
	bool,
	type Context,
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
	type PiRoamPrincipal,
	queries,
	query,
	type StoreSelf,
	str,
	type Tx,
	union,
	uuidv7,
} from "@earendil-works/pi-roam/v1";
import { edited } from "../artifacts/edits.ts";
import { DeckId, Drawing, Minutes, RoundCard, Slide, SlideId } from "../contract.ts";
import { presentationsPlugin } from "../plugin.ts";

const SLIDES_MAX = 200;
const VERSIONS_KEPT = 20;

const Of = obj({ deck: DeckId });
const About = obj({ round: int(), minutes: union([Minutes, nul()]) });

const Decks = presentationsPlugin.table("decks", {
	version: 1,
	columns: {
		deck: DeckId,
		about: json(About, { version: 1 }),
		run: str(),
		isNewRun: bool(),
	},
	key: ["deck"],
});

const Slides = presentationsPlugin.table("slides", {
	version: 1,
	columns: { deck: DeckId, id: str(), data: json(Slide, { version: 1 }) },
	key: ["deck", "id"],
});

const Versions = presentationsPlugin.table("versions", {
	version: 1,
	columns: { deck: DeckId, slide: str(), version: int(), html: str() },
	key: ["deck", "slide", "version"],
});

const Cards = presentationsPlugin.table("cards", {
	version: 1,
	columns: { deck: DeckId, round: int(), card: str() },
	key: ["deck", "round"],
});

/** Every deck's rows, and every write. */
export const DeckStore = presentationsPlugin.local("store", {
	version: 1,
	params: {},
	members: {
		decks: queries(obj({ about: About }), { of: Of }),
		slides: queries(obj({ data: Slide }), { of: Of }),
		cards: queries(RoundCard, { of: Of }),
		make: method(Of),
		drop: method(Of),
		source: method(obj({ deck: DeckId, slide: SlideId, version: opt(int()) }), obj({ html: str(), version: int() })),
		draw: method(obj({ deck: DeckId, drawing: Drawing }), Slide),
		plan: method(obj({ deck: DeckId, minutes: Minutes })),
		faults: method(obj({ deck: DeckId, slide: SlideId, version: int(), faults: arr(str()) })),
		removeSlide: method(obj({ deck: DeckId, slide: SlideId })),
		leaveCard: method(Of, RoundCard),
		hear: method(obj({ deck: DeckId, run: str() })),
	},
});

const tablesOf = (self: Pick<StoreSelf<PiRoamPrincipal>, "table">) => ({
	decks: self.table(Decks),
	slides: self.table(Slides),
	versions: self.table(Versions),
	cards: self.table(Cards),
});

type Rows = ReturnType<typeof tablesOf>;

const slidesOf = (deck: DeckId) => query(Slides).where((row) => eq(row.deck, deck));

export function serveStore(host: FacetHost<PiRoamPrincipal>): void {
	host.serve(DeckStore, (_params, self) => {
		const rows = tablesOf(self);

		const write = async (change: (tx: Tx) => void | Promise<void>, ctx: Context): Promise<null> =>
			self.tx(async (tx) => {
				await change(tx);

				return null;
			}, ctx);

		return {
			decks: self.queries(
				rows.decks,
				{ map: ({ about }) => ({ about }), reads: ["about"] },
				{ of: ({ deck }: { deck: DeckId }) => query(Decks).where((row) => eq(row.deck, deck)) },
			),
			slides: self.queries(
				rows.slides,
				{ map: ({ data }) => ({ data }), reads: ["data"] },
				{ of: ({ deck }: { deck: DeckId }) => slidesOf(deck) },
			),
			cards: self.queries(
				rows.cards,
				{ map: ({ round, card }) => ({ round, card }), reads: ["round", "card"] },
				{ of: ({ deck }: { deck: DeckId }) => query(Cards).where((row) => eq(row.deck, deck)) },
			),
			make: async ({ deck }, ctx) =>
				write((tx) => {
					tx.put(rows.decks, { deck, about: { round: 1, minutes: null }, run: "", isNewRun: false });
				}, ctx),
			drop: async ({ deck }, ctx) =>
				write((tx) => {
					tx.delete(rows.decks, { deck });
					tx.deleteWhere(rows.slides, (row) => eq(row.deck, deck));
					tx.deleteWhere(rows.versions, (row) => eq(row.deck, deck));
					tx.deleteWhere(rows.cards, (row) => eq(row.deck, deck));
				}, ctx),
			source: async ({ deck, slide: id, version }, ctx) =>
				self.tx(async (tx) => {
					const asked = version ?? (await slideIn(tx, rows, deck, id)).version;
					const found = await tx.get(rows.versions, { deck, slide: id, version: asked });

					if (found === undefined) {
						throw invalid("args", `"${id}" has no version ${String(asked)} any more.`);
					}

					return { html: found.html, version: asked };
				}, ctx),
			draw: async ({ deck, drawing }, ctx) => self.tx(async (tx) => drawn(tx, rows, deck, drawing), ctx),
			plan: async ({ deck, minutes }, ctx) =>
				write(async (tx) => {
					const { about } = await deckIn(tx, rows, deck);
					tx.update(rows.decks, { deck }, { about: { ...about, minutes } });
				}, ctx),
			faults: async ({ deck, slide: id, version, faults }, ctx) =>
				write(async (tx) => {
					const row = await tx.get(rows.slides, { deck, id });

					if (row?.data.version === version && String(row.data.faults) !== String(faults)) {
						tx.update(rows.slides, { deck, id }, { data: { ...row.data, faults } });
					}
				}, ctx),
			removeSlide: async ({ deck, slide: id }, ctx) =>
				write(async (tx) => {
					await slideIn(tx, rows, deck, id);
					tx.delete(rows.slides, { deck, id });
					tx.deleteWhere(rows.versions, (row) => and(eq(row.deck, deck), eq(row.slide, id)));
				}, ctx),
			leaveCard: async ({ deck }, ctx) =>
				self.tx(async (tx) => {
					const left = { round: (await deckIn(tx, rows, deck)).about.round, card: uuidv7() };
					tx.put(rows.cards, { deck, ...left });

					return left;
				}, ctx),
			hear: async ({ deck, run }, ctx) =>
				write(async (tx) => {
					if ((await deckIn(tx, rows, deck)).run !== run) {
						const isEmpty = (await allSlides(tx, rows, deck)).length === 0;
						tx.update(rows.decks, { deck }, { run, isNewRun: !isEmpty });
					}
				}, ctx),
		};
	});
}

async function drawn(tx: Tx, rows: Rows, deck: DeckId, drawing: Drawing): Promise<Slide> {
	const { slide: id, title, notes, before } = drawing;
	const all = await allSlides(tx, rows, deck);
	const old = all.find((each) => each.id === id);
	const others = all.filter((each) => each.id !== id);

	if (old === undefined && others.length >= SLIDES_MAX) {
		throw invalid("args", `A deck holds at most ${String(SLIDES_MAX)} slides.`);
	}

	if (old === undefined && title === undefined) {
		throw invalid("args", `There is no slide "${id}" yet: a new one needs a \`title\`.`);
	}

	const html = await htmlOf(tx, rows, deck, drawing, old);
	const round = await roundOf(tx, rows, deck);
	const version = (old?.version ?? 0) + (html === undefined ? 0 : 1);

	const slide: Slide = {
		id,
		title: title ?? old?.title ?? id,
		notes: notes ?? old?.notes ?? "",
		version,
		round: html === undefined ? (old?.round ?? round) : round,
		madeRound: old?.madeRound ?? round,
		place: placeOf(others, before, old),
		faults: html === undefined ? (old?.faults ?? []) : [],
	};

	tx.put(rows.slides, { deck, id, data: slide });

	if (html !== undefined) {
		tx.put(rows.versions, { deck, slide: id, version, html });

		tx.deleteWhere(rows.versions, (each) =>
			and(eq(each.deck, deck), eq(each.slide, id), lt(each.version, version - VERSIONS_KEPT)),
		);
	}

	return slide;
}

/** The HTML to keep as a new version; none when only the slide's words or place change. */
async function htmlOf(
	tx: Tx,
	rows: Rows,
	deck: DeckId,
	{ slide: id, html, edits }: Drawing,
	old: Slide | undefined,
): Promise<string | undefined> {
	if (html !== undefined && edits !== undefined) {
		throw invalid("args", "Give `html` or `edits`, not both.");
	}

	if (old === undefined && html === undefined) {
		throw invalid("args", `There is no slide "${id}" yet: a new one needs its \`html\`.`);
	}

	if (old === undefined || edits === undefined) {
		return html;
	}

	const now = await tx.get(rows.versions, { deck, slide: id, version: old.version });

	return edited(now?.html ?? "", edits);
}

function placeOf(others: readonly Slide[], before: string | undefined, old: Slide | undefined): number {
	const places = others.map(({ place }) => place);

	if (before === undefined) {
		return old?.place ?? Math.max(0, ...places) + 1;
	}

	const next = others.find(({ id }) => id === before);

	if (next === undefined) {
		throw invalid("args", `There is no other slide "${before}" in this deck.`);
	}

	return (Math.max(next.place - 1, ...places.filter((place) => place < next.place)) + next.place) / 2;
}

/** The round a drawing belongs to: a new one with the first drawing of a run after people wrote. */
async function roundOf(tx: Tx, rows: Rows, deck: DeckId): Promise<number> {
	const { about, isNewRun } = await deckIn(tx, rows, deck);

	if (!isNewRun) {
		return about.round;
	}

	const round = about.round + 1;
	tx.update(rows.decks, { deck }, { about: { ...about, round }, isNewRun: false });

	return round;
}

async function deckIn(tx: Tx, rows: Rows, deck: DeckId) {
	const row = await tx.get(rows.decks, { deck });

	if (row === undefined) {
		throw invalid("args", "This deck isn't there any more.");
	}

	return row;
}

async function slideIn(tx: Tx, rows: Rows, deck: DeckId, id: string): Promise<Slide> {
	const row = await tx.get(rows.slides, { deck, id });

	if (row === undefined) {
		throw invalid("args", `There is no slide "${id}" in this deck.`);
	}

	return row.data;
}

async function allSlides(tx: Tx, rows: Rows, deck: DeckId): Promise<readonly Slide[]> {
	return (await tx.page(rows.slides, slidesOf(deck), SLIDES_MAX)).items.map(({ data }) => data);
}
