// Tricks a model makes up: it says what a pet wears and where, and here that is put on the pet, since models are good at
// ideas and bad at counting pixels.
import { framesOf } from "./frames.ts";
import { type Drawn, isEmpty, type Look, type Part, type Trick, trickProblemsOf } from "./pet.ts";

const LEAST = 3;
/** Out of 255, for something that shows on a dark page. */
const LEAST_LIGHT = 70;
const LEAST_CONTRAST = 60;
const MOODS = ["calm", "walk", "hop", "done", "failed"];

export const INVENTS = `{ "name", "needs", "says"?, "wears"?, "colours"?, "times"?, "steps": [...] }

- needs: the things one must see to know what you do, such as "a top hat", "three oranges", "a drum and two sticks", or
  "nothing". Draw each of them in wears.
- wears: [{ "name", "where", and "rows" or "frames" }]. where is one of:
  "head" on top of your head, centred; "left" and "right" beside you on the ground; "front" before your belly;
  "around" flying in a ring over your head: give each of three oranges its own entry and they follow each other.
  rows: ["..aa..", ".abba.", ...], a letter per pixel and "." for nothing, 4 to 14 pixels wide and 4 to 10 high. frames:
  [rows, rows, ...] for what moves by itself, such as sticks that hit or a fish that bites.
- colours: [{ "key": "a", "hex": "#e2574c" }] for those letters, with letters your drawing doesn't use. Bright ones that
  differ from your own; the page may be dark, and a dark line is drawn around everything by itself.
- steps: 1 to 24 of { "ms", "mood"?, "by"?, "turn"?, "stretch"?, "left"? }. Each says how you are at its end, and you
  glide there in its ms, 40 to 4000. Several short ones look alive: crouch, leap, land, settle.
  mood: ${MOODS.join(", ")}. by: [right, down] from where you stand, -40 to 40, up is negative. turn: degrees, 360 is a
  whole turn, end on a multiple of it. stretch: [width, height] in percent, [115, 80] is squashed. left: true looks left.
- times: 1 to 8. All of it together takes 4 to 10 seconds.

For example:
{ "name": "juggle", "needs": "three balls", "says": "Don't blink.", "times": 6,
  "colours": [{ "key": "1", "hex": "#5fd0e8" }, { "key": "2", "hex": "#ffffff" }],
  "wears": [{ "name": "ball 1", "where": "around", "rows": [".11.", "1211", "1111", ".11."] },
    { "name": "ball 2", "where": "around", "rows": [".11.", "1211", "1111", ".11."] },
    { "name": "ball 3", "where": "around", "rows": [".11.", "1211", "1111", ".11."] }],
  "steps": [{ "ms": 300, "stretch": [104, 94] }, { "ms": 300, "by": [1, -1] }, { "ms": 300, "by": [-1, 0] }] }`;

interface Invented {
	readonly trick: Trick | undefined;
	/** What should be better, in words for the model. */
	readonly problems: readonly string[];
}

/** The trick for `pet` that a model made up in `INVENTS`' format; without a `pet`, one that wears nothing. */
export function inventedFor(pet: Drawn | undefined, value: unknown): Invented {
	if (typeof value !== "object" || value === null) {
		return { trick: undefined, problems: ["learned: give an object."] };
	}

	const { needs, wears, ...rest } = value as Record<string, unknown>;
	const things = pet !== undefined && Array.isArray(wears) ? (wears as readonly Worn[]) : [];
	const parts = pet === undefined ? [] : things.map((worn) => putOn(pet, worn));
	const trick = { ...rest, ...(parts.length === 0 ? {} : { parts }) } as Trick;
	const wrong = trickProblemsOf({ colours: pet?.colours ?? [] }, trick);

	if (wrong.length > 0) {
		return { trick: undefined, problems: wrong };
	}

	const isBare =
		pet !== undefined &&
		parts.length === 0 &&
		typeof needs === "string" &&
		!/^\W*(nothing|none|no)?\b\W*$/i.test(needs);

	return {
		trick,
		problems: [
			...(isBare ? [`wears: nobody can see ${needs}. Draw it.`] : []),
			...(pet === undefined ? [] : parts.flatMap((part) => looksOf(pet, trick, part))),
			...trick.steps
				.filter(({ mood }) => mood !== undefined && !MOODS.includes(mood))
				.map(({ mood }) => `steps: ${mood ?? ""} shows you with other things. Use ${MOODS.join(", ")}.`),
		],
	};
}

type Worn = Omit<Part, "at"> & { readonly where?: "head" | "left" | "right" | "front" | "around" };

function putOn(pet: Drawn, { where, ...look }: Worn): Part {
	const { left, right, head, floor, middle, edge } = bodyOf(pet);
	const [width, height] = sizeOf(look);
	const centred = Math.round(middle - (width - 1) / 2);

	const at = {
		head: [centred, head - height + 1],
		left: [Math.max(-edge, left - width + 2), floor - height + 1],
		right: [Math.min((pet.size[0] ?? 1) + edge - width, right - 1), floor - height + 1],
		front: [centred, floor - height],
		around: [centred, head - Math.round(height / 2)],
	}[where ?? "front"];

	return { ...look, at, moves: where === "around" ? "orbit" : (look.moves ?? "breathe") };
}

/** Where `pet` is on its own grid while it stands. */
function bodyOf(pet: Drawn) {
	const [wide = 1, high = 1] = pet.size;
	const [frame] = framesOf({ ...pet, plain: true }, "calm");
	const { width = 1, height = 1, pixels = [] } = frame ?? {};
	const edge = (width - wide) / 2;
	const top = height - high - 1;

	const seen = pixels.flatMap((colour, at) =>
		colour === undefined ? [] : [{ x: (at % width) - edge, y: Math.floor(at / width) - top }],
	);

	const xs = seen.map(({ x }) => x);
	const [left, right] = [Math.min(...xs), Math.max(...xs)];
	const middle = (wide - 1) / 2;
	const crown = seen.filter(({ x }) => Math.abs(x - middle) <= 2).map(({ y }) => y);

	return { left, right, middle, edge, head: Math.min(...crown), floor: Math.max(...seen.map(({ y }) => y)) };
}

function sizeOf({ rows, frames }: Look): readonly [number, number] {
	const all = frames ?? [rows ?? []];

	return [Math.max(1, ...all.flat().map((row) => row.length)), Math.max(1, ...all.map((one) => one.length))];
}

function looksOf(pet: Drawn, { colours = [] }: Trick, part: Part): readonly string[] {
	const [width, height] = sizeOf(part);
	const known = new Map([...pet.colours, ...colours].map(({ key, hex }) => [key, hex]));
	const own = mostOf(framesOf({ ...pet, plain: true }, "calm")[0]?.pixels ?? []);

	const main = mostOf(
		Array.from((part.frames?.flat() ?? part.rows ?? []).join("")).map((key) =>
			isEmpty(key) ? undefined : known.get(key),
		),
	);

	if (main === undefined || own === undefined) {
		return [`${part.name}: it is empty.`];
	}

	const [red, green, blue] = rgbOf(main);
	const light = red * 0.3 + green * 0.59 + blue * 0.11;
	const contrast = Math.hypot(...rgbOf(own).map((value, at) => value - (rgbOf(main)[at] ?? 0)));

	return [
		...(width < LEAST || height < LEAST ? [`${part.name}: too small to see. Make it at least 4 by 4 pixels.`] : []),
		...(light < LEAST_LIGHT ? [`${part.name}: too dark for a dark page. Use a lighter main colour.`] : []),
		...(contrast < LEAST_CONTRAST ? [`${part.name}: it has the colour of your body. Use another main colour.`] : []),
	];
}

function mostOf(colours: readonly (string | undefined)[]): string | undefined {
	const counts = new Map<string, number>();

	for (const colour of colours) {
		if (colour !== undefined) {
			counts.set(colour, (counts.get(colour) ?? 0) + 1);
		}
	}

	return [...counts].sort(([, a], [, b]) => b - a)[0]?.[0];
}

function rgbOf(hex: string): readonly [number, number, number] {
	const value = Number.parseInt(hex.slice(1), 16);

	return [value >> 16, (value >> 8) & 255, value & 255];
}
