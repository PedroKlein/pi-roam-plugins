// What a pet does with its time: what its errand asks of it, else whatever comes to its mind.
import { useEffect, useState } from "react";
import type { Mood, Pet } from "./pet.ts";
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
}

/** What `pet` does now; while `isHeld` it keeps doing it. */
export function useRoutine(pet: Pet, doing: Doing, mayWander: boolean, isHeld: boolean): Now {
	const isStill = useStill();
	const [idle, setIdle] = useState<Now>({ mood: "calm" });
	const isIdle = (doing === "free" || doing === "work") && mayWander && !isStill;
	const lines = doing === "work" ? pet.says?.work : pet.says?.calm;

	useEffect(() => {
		if (!isIdle || isHeld) {
			return undefined;
		}

		let timer: ReturnType<typeof setTimeout>;

		const work = (isTalking: boolean): void => {
			setIdle({ mood: "work", line: isTalking ? anyOf(lines) : undefined });
			timer = setTimeout(work, isTalking ? LINE_MS : between(WORK_MS), !isTalking && Math.random() < 0.25);
		};

		const live = (): void => {
			const habit = habitNow();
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
	}, [doing, isIdle, isHeld, lines]);

	return isIdle ? idle : { mood: MOOD[doing] };
}

function habitNow(): (typeof HABITS)[number] {
	const drawer = HABITS.flatMap((habit) => Array.from({ length: habit.odds }, () => habit));

	return drawer[Math.floor(Math.random() * drawer.length)] ?? HABITS[0];
}

function between([least, most]: readonly [number, number]): number {
	return least + Math.random() * (most - least);
}

function anyOf(lines: readonly string[] | undefined): string | undefined {
	return lines?.[Math.floor(Math.random() * lines.length)];
}
