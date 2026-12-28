// The sessions and places a person can mean, and which of them some words are about.
import type { SelectionRow, WorkspaceId } from "@earendil-works/pi-roam/v1";
import type { PlaceHere } from "./around.ts";

export interface Spot {
	readonly workspace: WorkspaceId;
	readonly name: string;
	/** The place a session is in; none for a place. */
	readonly place: string | undefined;
	readonly row: SelectionRow | undefined;
}

const FILLERS = new Set(
	"a an the my our that this session sessions chat place project one about of for in on to with please again o os as do da de no na sessao sessoes projeto".split(
		" ",
	),
);

const OPEN = /^(?:please )?(?:open|show me|show|take me to|bring me to|switch to) (.+?)[.!?]*$/i;

const WAITS =
	/^(?:(?:what|who|which (?:session|agent)s?)(?:'s| is| are)? (?:waits?|waiting)|(?:is |does )?(?:anything|anyone|anybody) (?:waits?|waiting)|(?:show me )?(?:the |my )?inbox)(?: (?:for|on) me)?(?: right now| now)?[.!?]*$/i;

/** What only a person may do: to answer for them, or to stop or delete something. */
const THEIRS =
	/^(?:please |can you |could you )*(?:(?:answer|approve|confirm|reject|decline|accept|deny)\b(?! me\b)(?=.*\b(?:it|that|question|request|for me)\b)|(?:delete|remove|archive|stop|cancel|close)\b(?=.*\bsession\b))(.*)$/i;

/** What the person wants of the app, as far as it takes no model to know. */
export type Wish =
	| { readonly kind: "waits" }
	| { readonly kind: "open"; readonly among: readonly Spot[] }
	| { readonly kind: "offer"; readonly where: string };

export function spotsOf(rows: readonly SelectionRow[], places: readonly PlaceHere[]): readonly Spot[] {
	const names = new Map(places.map(({ place, name }) => [place, name]));

	return [
		...rows.map((row) => ({
			workspace: row.row as WorkspaceId,
			name: row.name,
			place: names.get(row.parent) ?? "",
			row,
		})),
		...places.map(({ place, name }) => ({ workspace: place, name, place: undefined, row: undefined })),
	];
}

/** Whether both texts have a word in common that says something. */
export function areAlike(one: string, other: string): boolean {
	const words = tellingIn(other);

	return tellingIn(one).some((word) => words.some((each) => isAlike(word, each)));
}

/** What fits `words` best, several when nothing tells them apart; `share` of the words has to fit. */
export function spotsFor(words: string, spots: readonly Spot[], share = 0.5): readonly Spot[] {
	const wanted = tellingIn(words);

	const rated = spots.map((spot) => {
		const own = wordsIn(spot.name);
		const all = [...own, ...wordsIn(spot.place ?? "")];

		const hits = (among: readonly string[]) =>
			wanted.filter((word) => among.some((one) => isAlike(word, one))).length;

		return { spot, all: hits(all), own: hits(own) };
	});

	const most = Math.max(0, ...rated.map(({ all }) => all));

	if (most === 0 || most < wanted.length * share) {
		return [];
	}

	const best = rated.filter(({ all }) => all === most);
	const ownMost = Math.max(...best.map(({ own }) => own));

	return best.filter(({ own }) => own === ownMost).map(({ spot }) => spot);
}

export function wishIn(text: string, spots: readonly Spot[]): Wish | undefined {
	if (WAITS.test(text.trim())) {
		return { kind: "waits" };
	}

	const [, theirs] = THEIRS.exec(text.trim()) ?? [];

	if (theirs !== undefined) {
		return { kind: "offer", where: theirs.replaceAll(/\b(?:it|question|request|for me)\b/gi, "") };
	}

	const [, words = ""] = OPEN.exec(text.trim()) ?? [];
	const found = spotsFor(words, spots, 1);

	return found.length === 0 ? undefined : { kind: "open", among: found };
}

function tellingIn(text: string): readonly string[] {
	return wordsIn(text).filter((word) => !FILLERS.has(word));
}

function wordsIn(text: string): readonly string[] {
	return text
		.normalize("NFD")
		.replaceAll(/\p{M}/gu, "")
		.toLowerCase()
		.split(/[^\p{L}\p{N}]+/u)
		.filter((word) => word !== "");
}

function isAlike(word: string, other: string): boolean {
	const [short, long] = word.length < other.length ? [word, other] : [other, word];

	return short === long || (short.length >= 4 && long.startsWith(short));
}
