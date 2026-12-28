// Tricks a model makes up: it says what a pet wears and where, and here that is put on the pet, since models are good at
// ideas and bad at counting pixels.
import { framesOf } from "./frames.ts";
import { type Drawn, isEmpty, type Look, type Part, type Trick, trickProblemsOf } from "./pet.ts";
import { THINGS, type Where } from "./things.ts";

const LEAST = 3;
const SHORTEST_MS = 4000;
const TIMES_MAX = 8;
const FLYING_MAX = 5;
const LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789abcdefghijklmnopqrstuvwxyz";
/** Out of 255, for something that shows on a dark page. */
const LEAST_LIGHT = 70;
const LEAST_CONTRAST = 60;
const MOODS = ["calm", "walk", "hop", "done", "failed"];

export const INVENTS = `{ "name", "needs", "says"?, "wears"?, "colours"?, "times"?, "steps": [...] }

- needs: the things one must see to know what you do, such as "a top hat", "three oranges", "a drum and two sticks", or
  "nothing". Each of them is in wears.
- wears: things drawn for you, which look best: [{ "thing", "colour"?, "count"? }]. thing is one of: ${Object.keys(THINGS).join(", ")}.
  Each is put where it belongs. colour is a "#rrggbb" of your choice, count is for things that fly in a ring over your
  head: { "thing": "fruit", "colour": "#ff9a1f", "count": 3 } is three oranges juggled. The drum comes with its sticks and
  the rod with its fish.
  Only for something not in that list draw it yourself: { "name", "where", and "rows" or "frames" }. where is one of
  "head" on top of your head, centred; "left" and "right" beside you on the ground; "front" before your belly; "under" beneath your feet;
  "around" flying in a ring over your head.
  rows: ["..aa..", ".abba.", ...], a letter per pixel and "." for nothing, all equally long, 5 to 12 pixels wide and 5
  to 10 high. frames: [rows, rows, ...] for what moves by itself. Give it a clear outer shape and two or three colours.
- colours: [{ "key": "a", "hex": "#e2574c" }] for the letters of what you draw yourself, with letters your own drawing
  doesn't use. Bright ones that differ from your own; the page may be dark, and a dark line is drawn around everything.
- steps: 1 to 24 of { "ms", "mood"?, "by"?, "turn"?, "stretch"?, "left"? }. Each says how you are at its end, and you
  glide there in its ms, 40 to 4000. Several short ones look alive: crouch, leap, land, settle.
  mood: ${MOODS.join(", ")}. by: [right, down] from where you stood
  before the trick, not from the last step, -40 to 40, up is negative: a walk is [8, 0], [16, 0], [24, 0], and back.
  A moonwalk is that with left: true, so it looks left and slides right. turn: degrees, 360 is a
  whole turn, end on a multiple of it. stretch: [width, height] in percent, [115, 80] is squashed. left: true looks left.
- times: 1 to 8. All of it together takes 4 to 10 seconds.

For example:
{ "name": "juggle", "needs": "three balls", "says": "Don't blink.", "times": 6,
  "wears": [{ "thing": "ball", "colour": "#5fd0e8", "count": 3 }],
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
	const mine = Array.isArray(rest["colours"]) ? (rest["colours"] as Colours) : [];
	const taken = new Set([...(pet?.colours ?? []), ...mine].map(({ key }) => key));
	const worn = things.map((thing) => drawnThing(thing, taken));
	const parts = pet === undefined ? [] : worn.flatMap(({ looks }) => looks.map((look) => putOn(pet, look)));
	const colours = [...mine, ...worn.flatMap((one) => one.colours)];

	const trick = {
		...rest,
		...(parts.length === 0 ? {} : { parts }),
		...(colours.length === 0 ? {} : { colours }),
	} as Trick;

	const wrong = trickProblemsOf({ colours: pet?.colours ?? [] }, trick);

	if (wrong.length > 0) {
		return { trick: undefined, problems: wrong };
	}

	const once = trick.steps.reduce((sum, { ms }) => sum + ms, 0);
	const times = Math.max(trick.times ?? 1, Math.min(TIMES_MAX, Math.ceil(SHORTEST_MS / once)));

	const isBare =
		pet !== undefined &&
		parts.length === 0 &&
		typeof needs === "string" &&
		!/^\W*(nothing|none|no)?\b\W*$/i.test(needs);

	return {
		trick: { ...trick, times },
		problems: [
			...(isBare ? [`wears: nobody can see ${needs}. Draw it.`] : []),
			...(pet === undefined
				? []
				: parts
						.filter(({ name }) => things.some((one) => one.name === name))
						.flatMap((part) => looksOf(pet, trick, part))),
			...trick.steps
				.filter(({ mood }) => mood !== undefined && !MOODS.includes(mood))
				.map(({ mood }) => `steps: ${mood ?? ""} shows you with other things. Use ${MOODS.join(", ")}.`),
		],
	};
}

type Colours = Drawn["colours"];
type Placed = Omit<Part, "at"> & { readonly where?: Where };
type Worn = Placed & { readonly thing?: string; readonly colour?: string; readonly count?: number };

/** What `worn` looks like, with letters that aren't `taken` yet for the colours of a thing drawn here. */
function drawnThing(
	{ thing = "", colour, count = 1, ...drawn }: Worn,
	taken: Set<string>,
): { readonly looks: readonly Placed[]; readonly colours: Colours } {
	const known = Object.hasOwn(THINGS, thing) ? THINGS[thing] : undefined;

	if (known === undefined) {
		return { looks: [drawn], colours: [] };
	}

	const named = Object.entries(known.colours).map(([letter, hex], at) => {
		const key = Array.from(LETTERS).find((one) => !taken.has(one)) ?? letter;
		taken.add(key);

		return { letter, key, hex: at === 0 && isBright(colour) ? colour : hex };
	});

	const letters = new Map(named.map(({ letter, key }) => [letter, key]));

	const [rows = [], ...more] = known.frames.map((frame) =>
		frame.map((row) => row.replace(/[a-z]/g, (one) => letters.get(one) ?? one)),
	);

	const look = more.length === 0 ? { rows } : { frames: [rows, ...more] };
	const many = known.where === "around" ? Math.min(FLYING_MAX, Math.max(1, Math.round(count))) : 1;

	return {
		looks: Array.from({ length: many }, (_one, at) => ({
			name: many === 1 ? thing : `${thing} ${String(at + 1)}`,
			where: known.where,
			...look,
		})),
		colours: named.map(({ key, hex }) => ({ key, hex })),
	};
}

function putOn(pet: Drawn, { where, ...look }: Worn): Part {
	const { left, right, head, floor, middle, edge } = bodyOf(pet);
	const [width, height] = sizeOf(look);
	const centred = Math.round(middle - (width - 1) / 2);

	const at = {
		head: [centred, head - height + 1],
		left: [Math.max(-edge, left - width + 2), floor - height + 1],
		right: [Math.min((pet.size[0] ?? 1) + edge - width, right - 1), floor - height + 1],
		front: [centred, floor - height],
		under: [centred, floor - height + 1],
		around: [centred, head - Math.round(height / 2) - 3],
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

	const contrast = Math.hypot(...rgbOf(own).map((value, at) => value - (rgbOf(main)[at] ?? 0)));

	const isRagged = (part.frames ?? [part.rows ?? []]).some((rows) => new Set(rows.map((row) => row.length)).size > 1);

	return [
		...(isRagged ? [`${part.name}: make its rows equally long.`] : []),
		...(width < LEAST || height < LEAST ? [`${part.name}: too small to see. Make it at least 4 by 4 pixels.`] : []),
		...(!isBright(main) ? [`${part.name}: too dark for a dark page. Use a lighter main colour.`] : []),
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

/** Whether `hex` is a colour that shows on a dark page. */
function isBright(hex: string | undefined): hex is string {
	if (hex === undefined || !/^#[0-9a-f]{6}$/i.test(hex)) {
		return false;
	}

	const [red, green, blue] = rgbOf(hex);

	return red * 0.3 + green * 0.59 + blue * 0.11 >= LEAST_LIGHT;
}

function rgbOf(hex: string): readonly [number, number, number] {
	const value = Number.parseInt(hex.slice(1), 16);

	return [value >> 16, (value >> 8) & 255, value & 255];
}
