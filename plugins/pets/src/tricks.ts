// What every pet can do on the spot, in the same form as the tricks a pet learns.
import type { Pet, Step, Trick } from "./pet.ts";
import { cycleOf } from "./sprite.tsx";

const TURNS = 6;

/** Not on the spot, but back and forth on its ground. */
export const RUN = "run";

/** The trick of `pet` called `name`: one it learned, else one every pet can do. */
export function trickOf(pet: Pet, name: string): Trick | undefined {
	const wanted = name.trim().toLowerCase();

	return [...(pet.tricks ?? []), ...usualTricks(pet)].find((trick) => trick.name.toLowerCase() === wanted);
}

/** The names of everything `pet` can do. */
export function trickNames(pet: Pet): readonly string[] {
	return [...(pet.tricks ?? []), ...usualTricks(pet)].map(({ name }) => name);
}

const worn = new WeakMap<Trick, WeakMap<Pet, Pet>>();

/** `pet` with what it wears or holds for `trick`. */
export function dressedFor(pet: Pet, trick: Trick | undefined): Pet {
	if (trick?.parts === undefined || "sheet" in pet) {
		return pet;
	}

	const known = worn.get(trick) ?? new WeakMap<Pet, Pet>();
	const colours = [...pet.colours, ...(trick.colours ?? [])];
	const dressed = known.get(pet) ?? { ...pet, colours, parts: [...pet.parts, ...trick.parts] };
	known.set(pet, dressed);
	worn.set(trick, known);

	return dressed;
}

function usualTricks(pet: Pet): readonly Trick[] {
	const [hop, done] = [cycleOf(pet, "hop"), cycleOf(pet, "done")];

	return [
		{ name: RUN, steps: [{ mood: "walk", ms: 400 }] },
		{ name: "jump", times: 2, steps: [{ mood: "hop", ms: hop }] },
		{
			name: "dance",
			// It turns when it lands, so the word to turn comes halfway through a jump.
			steps: Array.from({ length: TURNS }, (_turn, turn) => ({
				mood: "done",
				ms: turn === 0 ? done / 2 : done,
				left: turn % 2 === 1,
			})),
		},
		{ name: "read", times: 3, steps: [{ mood: "read", ms: 4000 }] },
		{ name: "work", times: 3, steps: [{ mood: "work", ms: 4000 }] },
		{ name: "nap", times: 5, steps: [{ mood: "sleep", ms: 4000 }] },
		{
			name: "moonwalk",
			times: 2,
			// Always away from where it looks.
			steps: [
				...[-10, -20, -30].map((x): Step => ({ mood: "walk", ms: 500, left: false, by: [x, 0] })),
				...[-20, -10, 0].map((x): Step => ({ mood: "walk", ms: 500, left: true, by: [x, 0] })),
			],
		},
		{ name: "celebrate", times: 2, steps: [{ mood: "done", ms: done }] },
		{ name: "sulk", times: 2, steps: [{ mood: "failed", ms: 1600 }] },
		{
			name: "sit",
			steps: [
				{ ms: 200, stretch: [108, 86] },
				...Array.from({ length: 5 }, (): Step => ({ ms: 4000, stretch: [108, 86] })),
				{ ms: 200 },
			],
		},
		{
			name: "flip",
			steps: [
				{ ms: 120, stretch: [112, 82] },
				{ mood: "hop", ms: 260, by: [0, -14], turn: -180 },
				{ mood: "hop", ms: 260, turn: -360 },
				{ ms: 90, turn: -360, stretch: [114, 80] },
				{ ms: 120, turn: -360 },
			],
		},
		{ name: "spin", steps: [{ mood: "walk", ms: 700, turn: 720 }] },
		{
			name: "look around",
			steps: [
				{ ms: 700, left: true },
				{ ms: 600, left: false },
				{ ms: 700, left: true },
			],
		},
	];
}

const SQUASH: readonly Step[] = [
	{ ms: 80, stretch: [114, 80] },
	{ ms: 110, by: [0, -3], stretch: [92, 112] },
	{ ms: 120 },
];

/** How `pet` takes being poked for the `count`th time in a row. */
export function pokeOf(pet: Pet, count: number): Trick {
	const usual = (name: string) => trickOf(pet, name)?.steps ?? [];

	switch (count) {
		case 1:
			return { name: "poked", steps: [...SQUASH] };
		case 2:
			return { name: "poked", steps: usual("jump") };
		case 3:
			return { name: "poked", steps: usual("flip") };
		default:
			return { name: "poked", steps: [...SQUASH, { mood: "failed", ms: 1600, left: count % 2 === 0 }] };
	}
}

/** Waits for a thought. */
export const PONDER: Trick = {
	name: "ponder",
	times: 8,
	steps: [
		{ ms: 1800, turn: -4 },
		{ ms: 1400, left: true, turn: -4 },
	],
};

/** The agent answered. */
export const CHEER: Trick = {
	name: "cheer",
	steps: [
		{ ms: 120, stretch: [112, 84] },
		{ ms: 220, mood: "done", by: [0, -8], stretch: [92, 112] },
		{ ms: 180, mood: "done", stretch: [110, 88] },
		{ ms: 900, mood: "done" },
	],
};

/** The agent's run failed. */
export const SIGH: Trick = {
	name: "sigh",
	steps: [
		{ ms: 500, mood: "failed", stretch: [106, 90] },
		{ ms: 2200, mood: "failed" },
	],
};

/** Stops whatever it was at. */
export const REST: Trick = { name: "rest", steps: [{ ms: 150 }] };

export const PURR: Trick = {
	name: "petted",
	times: 3,
	steps: [{ ms: 180, turn: -5, stretch: [106, 92] }, { ms: 180, turn: 5, stretch: [103, 96] }, { ms: 120 }],
};
