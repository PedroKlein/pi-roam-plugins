// A pet as version 0.1.0 stored it. The tables' history starts with exactly this, so it never changes.
import { arr, bool, int, lit, obj, oneOf, opt, str, union } from "@earendil-works/pi-roam/v1";

const SIZE_MAX = 64;
const PETS_VERSION = 1;

const SHEET_MAX = 1_500_000;
const GRID = int({ min: -SIZE_MAX, max: SIZE_MAX * 2 });
const LENGTH = int({ min: 1, max: SIZE_MAX });

const Rows = arr(str({ max: SIZE_MAX }), { max: SIZE_MAX });
const Spot = arr(GRID, { min: 2, max: 2 });
const Box = arr(LENGTH, { min: 2, max: 2 });
const Colour = str({ min: 1, max: 1 });

const LOOK = {
	rows: opt(Rows),
	frames: opt(arr(Rows, { min: 1, max: 12 })),
	oval: opt(Box),
	box: opt(Box),
	colour: opt(Colour),
	at: opt(Spot),
	hidden: opt(bool()),
};

const Look = obj(LOOK);

const MOVES = ["still", "breathe", "step", "wag", "flap", "sway", "wave", "bounce", "blink", "twinkle"] as const;

const Part = obj({
	name: str({ min: 1, max: 40 }),
	...LOOK,
	at: Spot,
	mirror: opt(bool()),
	moves: opt(oneOf(...MOVES)),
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

const Colours = arr(obj({ key: Colour, hex: str({ pattern: "^#[0-9a-fA-F]{6}$" }) }), { min: 1, max: 32 });

const GAITS = ["walk", "hop", "float", "slide", "roll"] as const;

const Lines = arr(str({ min: 1, max: 80 }), { max: 12 });

const SHARED = {
	pet: lit(PETS_VERSION),
	name: str({ min: 1, max: 40 }),
	about: str({ max: 200 }),
	says: opt(obj({ calm: opt(Lines), work: opt(Lines), ask: opt(Lines), done: opt(Lines), failed: opt(Lines) })),
};

const Drawn = obj({
	...SHARED,
	size: Box,
	colours: Colours,
	outline: opt(Colour),
	gait: oneOf(...GAITS),
	plain: opt(bool()),
	parts: arr(Part, { min: 1, max: 60 }),
});

const Sheet = obj({
	...SHARED,
	sheet: str({ max: SHEET_MAX, pattern: "^data:image/(png|webp);base64,[A-Za-z0-9+/=]+$" }),
	frames: arr(int({ min: 0, max: 8 }), { min: 9, max: 9 }),
	smooth: bool(),
});

export const FirstPet = union([Drawn, Sheet]);
