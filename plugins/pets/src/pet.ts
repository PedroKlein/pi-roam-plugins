// What a pet is: one JSON text that describes any creature or thing, or that carries a finished sprite sheet. It is
// what people share, what agents write and what is stored.
import { arr, bool, checkValue, int, lit, obj, oneOf, opt, type Static, str, union } from "@earendil-works/pi-roam/v1";

/** What a pet can be doing. */
export const MOODS = ["calm", "walk", "hop", "work", "ask", "done", "failed", "read", "sleep"] as const;

export type Mood = (typeof MOODS)[number];

const SIZE_MAX = 64;
const PETS_VERSION = 1;

/** A sheet is a picture of at most this many characters. */
export const SHEET_MAX = 1_500_000;
const GRID = int({ min: -SIZE_MAX, max: SIZE_MAX * 2 });
const LENGTH = int({ min: 1, max: SIZE_MAX });

const Rows = arr(str({ max: SIZE_MAX }), { max: SIZE_MAX });
const Spot = arr(GRID, { min: 2, max: 2 });
const Box = arr(LENGTH, { min: 2, max: 2 });
const Colour = str({ min: 1, max: 1 });

const LOOK = {
	/** Pixels, a string per line; `.` and space are empty. */
	rows: opt(Rows),
	/** Several `rows`, shown in turn. */
	frames: opt(arr(Rows, { min: 1, max: 12 })),
	/** An ellipse that fills this box. */
	oval: opt(Box),
	box: opt(Box),
	/** The colour of an `oval` or a `box`. */
	colour: opt(Colour),
	at: opt(Spot),
	hidden: opt(bool()),
};

const Look = obj(LOOK);

/** How a part looks: pixels, or a filled shape. */
export type Look = Static<typeof Look>;

const MOVES = [
	"still",
	"breathe",
	"step",
	"wag",
	"flap",
	"sway",
	"wave",
	"bounce",
	"blink",
	"twinkle",
	"orbit",
] as const;

const Part = obj({
	name: str({ min: 1, max: 40 }),
	...LOOK,
	at: Spot,
	/** Drawn a second time on the other side. */
	mirror: opt(bool()),
	moves: opt(oneOf(...MOVES)),
	/** Another look in some moods. */
	when: opt(
		obj({
			calm: opt(Look),
			walk: opt(Look),
			hop: opt(Look),
			work: opt(Look),
			ask: opt(Look),
			done: opt(Look),
			failed: opt(Look),
			read: opt(Look),
			sleep: opt(Look),
		}),
	),
});

/** One part of a pet, such as an ear or a wheel. */
export type Part = Static<typeof Part>;

const Colours = arr(obj({ key: Colour, hex: str({ pattern: "^#[0-9a-fA-F]{6}$" }) }), { min: 1, max: 32 });

const GAITS = ["walk", "hop", "float", "slide", "roll"] as const;

const Lines = arr(str({ min: 1, max: 80 }), { max: 12 });

const Trait = int({ min: 0, max: 10 });

export const Nature = obj({ lively: opt(Trait), curious: opt(Trait), friendly: opt(Trait), sleepy: opt(Trait) });

/** What a pet is like, each from 0 to 10; 5 without. */
export type Nature = Static<typeof Nature>;

const Step = obj({
	ms: int({ min: 40, max: 4000 }),
	mood: opt(oneOf(...MOODS)),
	/** Where it is by the end of the step, in its own pixels from where it stands: right, down. */
	by: opt(arr(int({ min: -40, max: 40 }), { min: 2, max: 2 })),
	/** How far it is turned by the end of the step, in degrees. */
	turn: opt(int({ min: -1080, max: 1080 })),
	/** How wide and how high it is by the end of the step, in percent. */
	stretch: opt(arr(int({ min: 20, max: 200 }), { min: 2, max: 2 })),
	left: opt(bool()),
});

/** One movement of a trick. */
export type Step = Static<typeof Step>;

/** Something a pet can do on the spot, one step after the other. */
export const Trick = obj({
	name: str({ min: 1, max: 30 }),
	says: opt(str({ min: 1, max: 80 })),
	/** What it wears or holds meanwhile, with colours of its own. */
	parts: opt(arr(Part, { max: 20 })),
	colours: opt(Colours),
	steps: arr(Step, { min: 1, max: 24 }),
	times: opt(int({ min: 1, max: 8 })),
});

export type Trick = Static<typeof Trick>;

export const TRICKS_MAX = 24;

const SHARED = {
	pet: lit(PETS_VERSION),
	name: str({ min: 1, max: 40 }),
	about: str({ max: 200 }),
	nature: opt(Nature),
	/** How it talks and behaves, for the model that plays it. */
	character: opt(str({ max: 500 })),
	/** What it says now and then. */
	says: opt(
		obj({
			calm: opt(Lines),
			work: opt(Lines),
			ask: opt(Lines),
			done: opt(Lines),
			failed: opt(Lines),
			poked: opt(Lines),
			petted: opt(Lines),
		}),
	),
	/** What it learned to do, beside what every pet can. */
	tricks: opt(arr(Trick, { max: TRICKS_MAX })),
};

const Drawn = obj({
	...SHARED,
	size: Box,
	colours: Colours,
	/** The colour of the line around it; none without. */
	outline: opt(Colour),
	gait: oneOf(...GAITS),
	/** Without the letter, the laptop, the paper and the Zs it otherwise holds: its parts say it all. */
	plain: opt(bool()),
	parts: arr(Part, { min: 1, max: 60 }),
});

/** A pet described part by part. */
export type Drawn = Static<typeof Drawn>;

const Sheet = obj({
	...SHARED,
	/** 8 columns and 9 rows of the same size, as Codex pets have them. */
	sheet: str({ max: SHEET_MAX, pattern: "^data:image/(png|webp);base64,[A-Za-z0-9+/=]+$" }),
	/** How many frames each row has. */
	frames: arr(int({ min: 0, max: 8 }), { min: 9, max: 9 }),
	smooth: bool(),
});

/** A pet with every frame painted. */
export type Sheet = Static<typeof Sheet>;

export const Pet = union([Drawn, Sheet]);

export type Pet = Static<typeof Pet>;

/** What keeps `value` from being a pet, in words for whoever wrote it; none when it is one. */
export function problemsOf(value: unknown): readonly string[] {
	const wrong = isRecord(value) && "sheet" in value ? checkValue(Sheet, value) : checkValue(Drawn, value);

	if (wrong !== undefined) {
		return [typeof wrong === "string" ? wrong : JSON.stringify(wrong)];
	}

	const pet = value as Pet;

	return "sheet" in pet
		? []
		: [...problemsIn(pet), ...(pet.tricks ?? []).flatMap((trick) => trickProblems(pet, trick))];
}

/** What keeps `value` from being a trick of `pet`. */
export function trickProblemsOf(pet: Pick<Drawn, "colours">, value: unknown): readonly string[] {
	const wrong = checkValue(Trick, value);

	if (wrong !== undefined) {
		return [typeof wrong === "string" ? wrong : JSON.stringify(wrong)];
	}

	return trickProblems(pet, value as Trick);
}

function trickProblems(
	{ colours }: Pick<Drawn, "colours">,
	{ name, colours: own = [], parts = [] }: Trick,
): readonly string[] {
	const taken = own.filter(({ key, hex }) => colours.some((one) => one.key === key && one.hex !== hex));

	return [
		...taken.map(({ key }) => `${name}: the pet already has a colour named "${key}".`),
		...problemsIn({ colours: [...colours, ...own], parts }),
	];
}

function problemsIn({ colours, outline, parts }: Pick<Drawn, "colours" | "outline" | "parts">): readonly string[] {
	const known = new Set(colours.map(({ key }) => key));
	const problems: string[] = [];

	const check = (look: Look, where: string, needsLook: boolean): void => {
		const ways = [look.rows, look.frames, look.oval, look.box].filter((way) => way !== undefined).length;

		if (ways > 1 || (needsLook && ways === 0)) {
			problems.push(`${where}: give exactly one of rows, frames, oval and box.`);
		}

		if ((look.oval !== undefined || look.box !== undefined) && look.colour === undefined) {
			problems.push(`${where}: an oval or a box needs its colour.`);
		}

		const used = [...(look.frames ?? []), look.rows ?? [], look.colour === undefined ? [] : [look.colour]].flat();
		const unknown = [...new Set(used.join(""))].filter((key) => !isEmpty(key) && !known.has(key));

		if (unknown.length > 0) {
			problems.push(`${where}: no colour is named ${unknown.map((key) => `"${key}"`).join(", ")}.`);
		}
	};

	if (outline !== undefined && !known.has(outline)) {
		problems.push(`outline: no colour is named "${outline}".`);
	}

	for (const part of parts) {
		check(part, part.name, true);

		for (const mood of MOODS) {
			const look = part.when?.[mood];

			if (look !== undefined) {
				check(look, `${part.name} when ${mood}`, false);
			}
		}
	}

	return problems;
}

export function isEmpty(key: string): boolean {
	return key === "." || key === " ";
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Whether two names of pets or tricks are the same to a person. */
export function isSame(one: string, other: string): boolean {
	return one.toLowerCase() === other.toLowerCase();
}
