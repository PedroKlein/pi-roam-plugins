// Every explainer on the server, one row for each part, so that two changes never undo each other. Each write is one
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
	obj,
	opt,
	type PiRoamPrincipal,
	queries,
	query,
	type StoreSelf,
	str,
	type Tx,
	uuidv7,
} from "@earendil-works/pi-roam/v1";
import { edited } from "../artifacts/edits.ts";
import { Drawing, ExplainerId, Piece, PieceId, Recording, RecordingId, RoundCard } from "../contract.ts";
import { explainersPlugin } from "../plugin.ts";

const PIECES_MAX = 100;
const RECORDINGS_MAX = 40;
const VERSIONS_KEPT = 20;

const Of = obj({ explainer: ExplainerId });

const Explainers = explainersPlugin.table("explainers", {
	version: 1,
	columns: { explainer: ExplainerId, round: int(), run: str(), isNewRun: bool() },
	key: ["explainer"],
});

const Pieces = explainersPlugin.table("pieces", {
	version: 1,
	columns: { explainer: ExplainerId, id: str(), data: json(Piece, { version: 1 }) },
	key: ["explainer", "id"],
});

const Versions = explainersPlugin.table("versions", {
	version: 1,
	columns: { explainer: ExplainerId, piece: str(), version: int(), html: str() },
	key: ["explainer", "piece", "version"],
});

const Recordings = explainersPlugin.table("recordings", {
	version: 1,
	columns: { explainer: ExplainerId, id: str(), data: json(Recording, { version: 1 }) },
	key: ["explainer", "id"],
});

/** Apart from the recordings, which every page reads. */
const Texts = explainersPlugin.table("texts", {
	version: 1,
	columns: { explainer: ExplainerId, recording: str(), text: str() },
	key: ["explainer", "recording"],
});

const Cards = explainersPlugin.table("cards", {
	version: 1,
	columns: { explainer: ExplainerId, round: int(), card: str() },
	key: ["explainer", "round"],
});

/** Every explainer's rows, and every write. */
export const ExplainerStore = explainersPlugin.local("store", {
	version: 1,
	params: {},
	members: {
		explainers: queries(obj({ round: int() }), { of: Of }),
		pieces: queries(obj({ data: Piece }), { of: Of }),
		recordings: queries(obj({ data: Recording }), { of: Of }),
		cards: queries(RoundCard, { of: Of }),
		make: method(Of),
		drop: method(Of),
		source: method(
			obj({ explainer: ExplainerId, piece: PieceId, version: opt(int()) }),
			obj({ html: str(), version: int(), recordings: arr(obj({ id: str(), text: str() })) }),
		),
		recording: method(obj({ explainer: ExplainerId, recording: RecordingId }), obj({ text: str() })),
		draw: method(obj({ explainer: ExplainerId, drawing: Drawing }), Piece),
		record: method(obj({ explainer: ExplainerId, data: Recording, text: str() })),
		faults: method(obj({ explainer: ExplainerId, piece: PieceId, version: int(), faults: arr(str()) })),
		removePiece: method(obj({ explainer: ExplainerId, piece: PieceId }), obj({ gone: arr(str()) })),
		leaveCard: method(Of, RoundCard),
		hear: method(obj({ explainer: ExplainerId, run: str() })),
	},
});

const tablesOf = (self: Pick<StoreSelf<PiRoamPrincipal>, "table">) => ({
	explainers: self.table(Explainers),
	pieces: self.table(Pieces),
	versions: self.table(Versions),
	recordings: self.table(Recordings),
	texts: self.table(Texts),
	cards: self.table(Cards),
});

type Rows = ReturnType<typeof tablesOf>;
interface OfOne {
	readonly explainer: ExplainerId;
}

const piecesOf = (explainer: ExplainerId) => query(Pieces).where((row) => eq(row.explainer, explainer));
const recordingsOf = (explainer: ExplainerId) => query(Recordings).where((row) => eq(row.explainer, explainer));

export function serveStore(host: FacetHost<PiRoamPrincipal>): void {
	host.serve(ExplainerStore, (_params, self) => {
		const rows = tablesOf(self);

		const write = async (change: (tx: Tx) => void | Promise<void>, ctx: Context): Promise<null> =>
			self.tx(async (tx) => {
				await change(tx);

				return null;
			}, ctx);

		return {
			explainers: self.queries(
				rows.explainers,
				{ map: ({ round }) => ({ round }), reads: ["round"] },
				{ of: ({ explainer }: OfOne) => query(Explainers).where((row) => eq(row.explainer, explainer)) },
			),
			pieces: self.queries(
				rows.pieces,
				{ map: ({ data }) => ({ data }), reads: ["data"] },
				{ of: ({ explainer }: OfOne) => piecesOf(explainer) },
			),
			recordings: self.queries(
				rows.recordings,
				{ map: ({ data }) => ({ data }), reads: ["data"] },
				{ of: ({ explainer }: OfOne) => recordingsOf(explainer) },
			),
			cards: self.queries(
				rows.cards,
				{ map: ({ round, card }) => ({ round, card }), reads: ["round", "card"] },
				{ of: ({ explainer }: OfOne) => query(Cards).where((row) => eq(row.explainer, explainer)) },
			),
			make: async ({ explainer }, ctx) =>
				write((tx) => {
					tx.put(rows.explainers, { explainer, round: 1, run: "", isNewRun: false });
				}, ctx),
			drop: async ({ explainer }, ctx) =>
				write((tx) => {
					tx.delete(rows.explainers, { explainer });
					tx.deleteWhere(rows.pieces, (row) => eq(row.explainer, explainer));
					tx.deleteWhere(rows.versions, (row) => eq(row.explainer, explainer));
					tx.deleteWhere(rows.recordings, (row) => eq(row.explainer, explainer));
					tx.deleteWhere(rows.texts, (row) => eq(row.explainer, explainer));
					tx.deleteWhere(rows.cards, (row) => eq(row.explainer, explainer));
				}, ctx),
			source: async ({ explainer, piece: id, version }, ctx) =>
				self.tx(async (tx) => {
					const piece = pieceIn(await allPieces(tx, rows, explainer), id);
					const asked = version ?? piece.version;
					const found = await tx.get(rows.versions, { explainer, piece: id, version: asked });

					if (found === undefined) {
						throw invalid("args", `"${id}" has no version ${String(asked)} any more.`);
					}

					const recordings = await Promise.all(
						piece.recordings.map(async (recording) => ({
							id: recording,
							text: (await tx.get(rows.texts, { explainer, recording }))?.text ?? "null",
						})),
					);

					return { html: found.html, version: asked, recordings };
				}, ctx),
			recording: async ({ explainer, recording }, ctx) =>
				self.tx(async (tx) => {
					const found = await tx.get(rows.texts, { explainer, recording });

					if (found === undefined) {
						throw invalid("args", `There is no recording "${recording}" here.`);
					}

					return { text: found.text };
				}, ctx),
			draw: async ({ explainer, drawing }, ctx) => self.tx(async (tx) => drawn(tx, rows, explainer, drawing), ctx),
			record: async ({ explainer, data, text }, ctx) =>
				write(async (tx) => {
					const { items: all } = await tx.page(rows.recordings, recordingsOf(explainer), RECORDINGS_MAX);
					const old = all.find(({ id }) => id === data.id);

					if (old === undefined && all.length >= RECORDINGS_MAX) {
						throw invalid("args", `An explainer holds at most ${String(RECORDINGS_MAX)} recordings.`);
					}

					const version = (old?.data.version ?? 0) + 1;
					tx.put(rows.recordings, { explainer, id: data.id, data: { ...data, version } });
					tx.put(rows.texts, { explainer, recording: data.id, text });
				}, ctx),
			faults: async ({ explainer, piece: id, version, faults }, ctx) =>
				write(async (tx) => {
					const row = await tx.get(rows.pieces, { explainer, id });

					if (row?.data.version === version && String(row.data.faults) !== String(faults)) {
						tx.update(rows.pieces, { explainer, id }, { data: { ...row.data, faults } });
					}
				}, ctx),
			removePiece: async ({ explainer, piece: id }, ctx) =>
				self.tx(async (tx) => {
					const all = await allPieces(tx, rows, explainer);
					pieceIn(all, id);
					const gone = withThoseUnder(all, id);

					for (const each of gone) {
						tx.delete(rows.pieces, { explainer, id: each });
						tx.deleteWhere(rows.versions, (row) => and(eq(row.explainer, explainer), eq(row.piece, each)));
					}

					return { gone };
				}, ctx),
			leaveCard: async ({ explainer }, ctx) =>
				self.tx(async (tx) => {
					const left = { round: (await explainerIn(tx, rows, explainer)).round, card: uuidv7() };
					tx.put(rows.cards, { explainer, ...left });

					return left;
				}, ctx),
			hear: async ({ explainer, run }, ctx) =>
				write(async (tx) => {
					if ((await explainerIn(tx, rows, explainer)).run !== run) {
						const isEmpty = (await allPieces(tx, rows, explainer)).length === 0;
						tx.update(rows.explainers, { explainer }, { run, isNewRun: !isEmpty });
					}
				}, ctx),
		};
	});
}

async function drawn(tx: Tx, rows: Rows, explainer: ExplainerId, drawing: Drawing): Promise<Piece> {
	const { part: id, title, before, sources, recordings } = drawing;
	const all = await allPieces(tx, rows, explainer);
	const old = all.find((each) => each.id === id);

	if (old === undefined && all.length >= PIECES_MAX) {
		throw invalid("args", `An explainer holds at most ${String(PIECES_MAX)} parts.`);
	}

	if (old === undefined && title === undefined) {
		throw invalid("args", `There is no part "${id}" yet: a new one needs a \`title\`.`);
	}

	const under = drawing.under ?? old?.under ?? null;

	if (under !== null) {
		pieceIn(all, under.piece);

		if (withThoseUnder(all, id).includes(under.piece)) {
			throw invalid("args", `"${id}" can't stand under itself.`);
		}
	}

	for (const recording of recordings ?? []) {
		if ((await tx.get(rows.recordings, { explainer, id: recording })) === undefined) {
			throw invalid("args", `There is no recording "${recording}" here yet: keep it first.`);
		}
	}

	const html = await htmlOf(tx, rows, explainer, drawing, old);
	const isRedrawn = html !== undefined || (title !== undefined && title !== old?.title) || recordings !== undefined;
	const round = await roundOf(tx, rows, explainer);
	const beside = all.filter((each) => each.id !== id && each.under?.piece === under?.piece);

	const piece: Piece = {
		id,
		title: title ?? old?.title ?? id,
		under,
		sources: sources ?? old?.sources ?? [],
		recordings: recordings ?? old?.recordings ?? [],
		version: (old?.version ?? 0) + (isRedrawn ? 1 : 0),
		round: isRedrawn ? round : (old?.round ?? round),
		madeRound: old?.madeRound ?? round,
		place: placeOf(beside, before, old),
		faults: isRedrawn ? [] : (old?.faults ?? []),
	};

	tx.put(rows.pieces, { explainer, id, data: piece });

	if (isRedrawn) {
		const now = html ?? (await versionIn(tx, rows, explainer, id, old?.version));
		tx.put(rows.versions, { explainer, piece: id, version: piece.version, html: now });

		tx.deleteWhere(rows.versions, (each) =>
			and(eq(each.explainer, explainer), eq(each.piece, id), lt(each.version, piece.version - VERSIONS_KEPT)),
		);
	}

	return piece;
}

/** The HTML to keep as a new version; none when it stays the same. */
async function htmlOf(
	tx: Tx,
	rows: Rows,
	explainer: ExplainerId,
	{ part: id, html, edits }: Drawing,
	old: Piece | undefined,
): Promise<string | undefined> {
	if (html !== undefined && edits !== undefined) {
		throw invalid("args", "Give `html` or `edits`, not both.");
	}

	if (old === undefined && html === undefined) {
		throw invalid("args", `There is no part "${id}" yet: a new one needs its \`html\`.`);
	}

	return edits === undefined ? html : edited(await versionIn(tx, rows, explainer, id, old?.version), edits);
}

async function versionIn(
	tx: Tx,
	rows: Rows,
	explainer: ExplainerId,
	piece: string,
	version: number | undefined,
): Promise<string> {
	return (await tx.get(rows.versions, { explainer, piece, version: version ?? 1 }))?.html ?? "";
}

/** Among the parts beside it: those that stand alone, or say more about the same one. */
function placeOf(beside: readonly Piece[], before: string | undefined, old: Piece | undefined): number {
	const places = beside.map(({ place }) => place);

	if (before === undefined) {
		return old?.place ?? Math.max(0, ...places) + 1;
	}

	const next = beside.find(({ id }) => id === before);

	if (next === undefined) {
		throw invalid("args", `There is no part "${before}" beside this one.`);
	}

	return (Math.max(next.place - 1, ...places.filter((place) => place < next.place)) + next.place) / 2;
}

/** The round a drawing belongs to: a new one with the first drawing of a run after people wrote. */
async function roundOf(tx: Tx, rows: Rows, explainer: ExplainerId): Promise<number> {
	const { round, isNewRun } = await explainerIn(tx, rows, explainer);

	if (!isNewRun) {
		return round;
	}

	tx.update(rows.explainers, { explainer }, { round: round + 1, isNewRun: false });

	return round + 1;
}

async function explainerIn(tx: Tx, rows: Rows, explainer: ExplainerId) {
	const row = await tx.get(rows.explainers, { explainer });

	if (row === undefined) {
		throw invalid("args", "This explainer isn't there any more.");
	}

	return row;
}

function pieceIn(all: readonly Piece[], id: string): Piece {
	const piece = all.find((each) => each.id === id);

	if (piece === undefined) {
		throw invalid("args", `There is no part "${id}" in this explainer.`);
	}

	return piece;
}

function withThoseUnder(all: readonly Piece[], id: string): string[] {
	return [id, ...all.filter(({ under }) => under?.piece === id).flatMap((each) => withThoseUnder(all, each.id))];
}

async function allPieces(tx: Tx, rows: Rows, explainer: ExplainerId): Promise<readonly Piece[]> {
	return (await tx.page(rows.pieces, piecesOf(explainer), PIECES_MAX)).items.map(({ data }) => data);
}
