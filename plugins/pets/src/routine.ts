// What a pet does with its time: what its errand asks of it, else whatever comes to its mind.
import { useEffect, useState } from "react";
import type { Mood, Pet } from "./pet.ts";
import { cycleOf } from "./sprite.tsx";
import { useStill } from "./walk.ts";

type Doing = "asleep" | "ask" | "nap" | "told" | "failed" | "meet" | "work" | "free";

const MOOD: Record<Doing, Mood> = {
	asleep: "sleep",
	ask: "ask",
	nap: "sleep",
	told: "done",
	failed: "failed",
	meet: "done",
	work: "work",
	free: "calm",
};

const LINE_MS = 5000;
const WORK_MS = [15_000, 40_000] as const;

/** What it does on its own, how long, and how likely it is beside the others. */
const HABITS = [
	{ mood: "calm", ms: [3000, 9000], odds: 5 },
	{ mood: "calm", ms: [2500, 5000], odds: 6, walks: true },
	{ mood: "read", ms: [6000, 14_000], odds: 2 },
	{ mood: "hop", ms: [700, 1400], odds: 1 },
	{ mood: "done", ms: [1100, 2200], odds: 1 },
	{ mood: "sleep", ms: [15_000, 40_000], odds: 2 },
	{ mood: "calm", ms: [LINE_MS, LINE_MS], odds: 1, talks: true },
] as const satisfies readonly {
	mood: Mood;
	ms: readonly [number, number];
	odds: number;
	walks?: true;
	talks?: true;
}[];

interface Now {
	readonly mood: Mood;
	/** Where it went, from 0 to 1 of its ground; at home without. */
	readonly at?: number | undefined;
	readonly line?: string | undefined;
	readonly left?: boolean | undefined;
}

interface Beat {
	readonly mood: Mood;
	readonly ms: number;
	readonly left?: boolean;
}

export const TRICKS = ["jump", "dance", "read"] as const;

/** What it does when told to. */
export type Trick = (typeof TRICKS)[number];

const READ_MS = 12_000;
const TURNS = 6;

function beatsOf(pet: Pet, trick: Trick): readonly Beat[] {
	const once = cycleOf(pet, "done");

	switch (trick) {
		case "jump":
			return [{ mood: "hop", ms: cycleOf(pet, "hop") * 2.5 }];
		case "dance":
			// It turns when it lands, so the word to turn comes halfway through a jump.
			return Array.from({ length: TURNS }, (_turn, turn) => ({
				mood: "done",
				ms: turn === 0 ? once / 2 : once,
				left: turn % 2 === 1,
			}));
		case "read":
			return [{ mood: "read", ms: READ_MS }];
	}
}

interface Routine {
	readonly now: Now;
	/** Puts it at a spot, from 0 to 1 of its ground. */
	readonly settle: (at: number) => void;
	readonly perform: (trick: Trick) => void;
}

/** How free a pet is: to walk about, to do as it likes on the spot, or to do nothing by itself. */
export type Freedom = "wander" | "stay" | "still";

/** What `pet` does now; while `isHeld` it keeps doing it. */
export function useRoutine(pet: Pet, doing: Doing, freedom: Freedom, isHeld: boolean): Routine {
	const isStill = useStill();
	const [idle, setIdle] = useState<Now>({ mood: "calm" });
	const [beats, setBeats] = useState<readonly Beat[]>([]);
	const [beat] = beats;
	const isFree = doing === "free" || doing === "work";
	const isIdle = isFree && freedom !== "still" && !isStill;
	const isWaiting = !isIdle || isHeld || beat !== undefined;
	const lines = doing === "work" ? pet.says?.work : pet.says?.calm;

	useEffect(() => {
		if (beat === undefined) {
			return undefined;
		}

		const timer = setTimeout(() => {
			setBeats((before) => before.slice(1));
		}, beat.ms);

		return () => {
			clearTimeout(timer);
		};
	}, [beat]);

	useEffect(() => {
		if (isWaiting) {
			return undefined;
		}

		let timer: ReturnType<typeof setTimeout>;

		const work = (isTalking: boolean): void => {
			setIdle(({ at }) => ({ mood: "work", at, line: isTalking ? anyOf(lines) : undefined }));
			timer = setTimeout(work, isTalking ? LINE_MS : between(WORK_MS), !isTalking && Math.random() < 0.25);
		};

		const live = (): void => {
			const habit = habitNow(freedom === "wander");
			const { mood, ms } = habit;

			setIdle(({ at }) => ({
				mood,
				at: "walks" in habit ? Math.random() : at,
				line: "talks" in habit ? anyOf(lines) : undefined,
			}));

			timer = setTimeout(live, between(ms));
		};

		if (doing === "work") {
			work(false);
		} else {
			live();
		}

		return () => {
			clearTimeout(timer);
		};
	}, [doing, isWaiting, freedom, lines]);

	const usual = isIdle ? idle : { mood: MOOD[doing], at: isFree ? idle.at : undefined };

	return {
		now: isFree && beat !== undefined ? { mood: beat.mood, left: beat.left, at: idle.at } : usual,
		settle: (at) => {
			setBeats([]);
			setIdle({ mood: "calm", at });
		},
		perform: (trick) => {
			setBeats(beatsOf(pet, trick));
		},
	};
}

function habitNow(mayWalk: boolean): (typeof HABITS)[number] {
	const drawer = HABITS.filter((habit) => mayWalk || !("walks" in habit)).flatMap((habit) =>
		Array.from({ length: habit.odds }, () => habit),
	);

	return drawer[Math.floor(Math.random() * drawer.length)] ?? HABITS[0];
}

function between([least, most]: readonly [number, number]): number {
	return least + Math.random() * (most - least);
}

function anyOf(lines: readonly string[] | undefined): string | undefined {
	return lines?.[Math.floor(Math.random() * lines.length)];
}
