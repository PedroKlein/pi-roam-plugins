// What a pet does with its time: what its errand asks of it, what it was told, else what its mind comes up with.
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { type Needs, needsAfter, RESTED, type Senses, type Urge, urgeOf } from "./mind.ts";
import type { Mood, Pet, Step, Trick } from "./pet.ts";
import { RUN, trickOf } from "./tricks.ts";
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

const LINE_MS = 6000;
/** Between something it did and its next idea. */
const PAUSE_MS = 2000;
/** The same while it is busy. */
const BREATH_MS = 300;
const REST_MS = 1500;
const RESTS_EVERY_MS = 15_000;
const SETTLE_MS = 350;
const TYPING_MS = 4000;

/** How it looks while it does what it feels like, and for how long. */
const HABITS: Record<Urge, { readonly mood: Mood; readonly ms: readonly [number, number] }> = {
	idle: { mood: "calm", ms: [2500, 7000] },
	look: { mood: "calm", ms: [2000, 3000] },
	stroll: { mood: "calm", ms: [2500, 6000] },
	explore: { mood: "calm", ms: [9000, 20_000] },
	return: { mood: "calm", ms: [4000, 8000] },
	read: { mood: "read", ms: [6000, 14_000] },
	play: { mood: "calm", ms: [2500, 3500] },
	sit: { mood: "calm", ms: [8000, 16_000] },
	nap: { mood: "sleep", ms: [12_000, 28_000] },
	talk: { mood: "calm", ms: [LINE_MS, LINE_MS] },
	visit: { mood: "calm", ms: [3000, 5000] },
	work: { mood: "work", ms: [12_000, 30_000] },
};

const GAMES = ["jump", "celebrate", "flip", "dance", "spin"] as const;

interface Now {
	readonly mood: Mood;
	/** Where it went, from 0 to 1 of its ground; at home without. */
	readonly at?: number | undefined;
	readonly line?: string | undefined;
	readonly left?: boolean | undefined;
}

/** How free a pet is: to go anywhere, to walk about on its ground or only on what it climbed, on the spot, or not at all. */
export type Freedom = "explore" | "wander" | "pace" | "stay" | "still";

interface Life {
	readonly freedom: Freedom;
	/** It keeps doing what it does. */
	readonly isHeld: boolean;
	/** Where it starts, from 0 to 1 of its ground. */
	readonly start: number | undefined;
	readonly isUp: boolean;
	/** What it was told to go on with, over and over. */
	readonly busy: Trick | undefined;
	readonly isThere: () => boolean;
	readonly hasNews: boolean;
	/** Looks for something to climb; whether there is anything. */
	readonly explore: () => boolean;
	/** Walks along what it is on; whether there is room. */
	readonly pace: () => boolean;
	readonly comeDown: () => void;
	/** Says nothing by itself, not even with a trick. */
	readonly isSilent: boolean;
	readonly hasCompany: boolean;
	/** Goes to another pet. */
	readonly visit: () => void;
	/** What it would say now. */
	readonly line: () => { readonly say: string; readonly mood: Mood } | undefined;
}

interface Routine {
	readonly now: Now;
	/** The movement it is at, and the trick that is part of. */
	readonly step: Step | undefined;
	readonly trick: Trick | undefined;
	/** Puts it at a spot, from 0 to 1 of its ground; at home without. */
	readonly settle: (at: number | undefined) => void;
	readonly perform: (trick: Trick) => void;
	/** Somebody is nice to it. */
	readonly cheer: () => void;
}

interface Beat {
	readonly step: Step;
	readonly trick: Trick;
}

/** How long a pet takes for all of `trick`. */
export function msOf({ steps, times = 1 }: Trick): number {
	return times * steps.reduce((sum, { ms }) => sum + ms, 0);
}

/** What brings a pet back to where `trick` began when that ends elsewhere. */
function backFrom(trick: Trick): readonly Beat[] {
	const { by, stretch, turn = 0, left } = trick.steps.at(-1) ?? {};
	const step: Step = { ms: SETTLE_MS, mood: "walk", turn, ...(left === undefined ? {} : { left }) };

	return by === undefined && stretch === undefined ? [] : [{ step, trick }];
}

/** What `pet` does now. */
export function useRoutine(pet: Pet, doing: Doing, life: Life): Routine {
	const { freedom, isHeld, start, isUp, hasNews, busy } = life;
	const isStill = useStill();
	const [idle, setIdle] = useState<Now>({ mood: "calm", at: start });
	const [beats, setBeats] = useState<readonly Beat[]>([]);
	const needs = useRef<Needs>(RESTED);
	const last = useRef<Urge>("idle");
	const restedAt = useRef<number>(undefined);
	const [beat] = beats;
	const isFree = doing === "free" || doing === "work";
	const isIdle = isFree && freedom !== "still" && !isStill;
	const isBusy = busy !== undefined;
	const isWaiting = freedom === "still" || isStill || isHeld || beat !== undefined;

	const perform = (trick: Trick) => {
		const rounds = Array.from({ length: trick.times ?? 1 }, () => trick.steps.map((step) => ({ step, trick })));
		setIdle(({ at }) => ({ mood: "calm", at }));
		setBeats(isStill ? [] : [...rounds.flat(), ...backFrom(trick)]);
	};

	useEffect(() => {
		if (beat === undefined) {
			return undefined;
		}

		const timer = setTimeout(() => {
			setBeats((before) => (before[0] === beat ? before.slice(1) : before));
		}, beat.step.ms);

		return () => {
			clearTimeout(timer);
		};
	}, [beat]);

	/** One more round of what it is busy with, or now and then a short rest; answers for how long. */
	const goOn = (trick: Trick): number => {
		if (!life.isThere()) {
			return BREATH_MS;
		}

		restedAt.current ??= performance.now();

		if (performance.now() - restedAt.current > RESTS_EVERY_MS) {
			restedAt.current = performance.now();
			setIdle(({ at }) => ({ mood: "calm", at }));

			return REST_MS;
		}

		if (trick.name !== RUN) {
			perform(trick);
		} else if (!isUp || !life.pace()) {
			life.comeDown();
			setIdle(({ at = 0 }) => ({ mood: "calm", at: at < 0.5 ? 0.6 + Math.random() * 0.4 : Math.random() * 0.4 }));
		}

		return BREATH_MS;
	};

	/** Does the next thing that comes to its mind, and answers for how long. */
	const live = useEffectEvent((): number => {
		if (busy !== undefined) {
			return goOn(busy);
		}

		const senses: Senses = {
			isWorking: doing === "work",
			isTyping: isTyping(),
			isNight: isNight(),
			mayWalk: freedom === "wander" || freedom === "explore",
			mayPace: isUp && freedom !== "stay",
			mayClimb: freedom === "explore",
			isUp,
			hasCompany: life.hasCompany,
			hasNews,
		};

		const urge = urgeOf(needs.current, pet.nature ?? {}, senses, last.current, Math.random());
		needs.current = needsAfter(needs.current, urge);
		last.current = urge;
		const { mood, ms } = HABITS[urge];
		const said = urge === "talk" ? life.line() : undefined;

		const paces = urge === "stroll" && isUp && life.pace();

		const comesDown = urge === "return" || (urge === "stroll" && isUp && !paces);

		if (comesDown && freedom !== "pace") {
			life.comeDown();
		}

		const goes = (urge === "stroll" && !paces && freedom !== "pace") || (urge === "explore" && !life.explore());

		if (urge === "visit") {
			life.visit();
		}

		if (urge === "play") {
			const game = trickOf(pet, anyOf([...GAMES, ...(pet.tricks ?? []).map(({ name }) => name)]) ?? "jump");
			const { says, ...quietly } = game ?? { name: "", steps: [] };
			perform(says === undefined || life.isSilent ? quietly : { ...quietly, says });
		}

		if (urge === "sit" || urge === "look") {
			perform(trickOf(pet, urge === "sit" ? "sit" : "look around") ?? { name: "", steps: [] });
		}

		setIdle(({ at }) => ({ mood: said?.mood ?? mood, at: goes ? Math.random() : at, line: said?.say }));

		return between(ms);
	});

	useEffect(() => {
		if (isWaiting || (doing !== "free" && doing !== "work")) {
			return undefined;
		}

		let timer: ReturnType<typeof setTimeout>;

		const next = () => {
			timer = setTimeout(next, live());
		};

		timer = setTimeout(next, isBusy ? BREATH_MS : PAUSE_MS);

		return () => {
			clearTimeout(timer);
		};
	}, [doing, isWaiting, isBusy]);

	const usual = isIdle ? idle : { mood: MOOD[doing], at: isFree ? idle.at : undefined };
	const { step, trick } = isFree || doing === "asleep" ? (beat ?? {}) : {};

	return {
		now: step === undefined ? usual : { mood: step.mood ?? "calm", left: step.left, at: idle.at, line: trick?.says },
		step,
		trick,
		settle: (at) => {
			setBeats([]);
			setIdle({ mood: "calm", at });
		},
		perform,
		cheer: () => {
			needs.current = { ...needs.current, energy: Math.min(1, needs.current.energy + 0.2), company: 0 };
		},
	};
}

function isTyping(): boolean {
	return performance.now() - typedAt < TYPING_MS;
}

let typedAt = Number.NEGATIVE_INFINITY;

/** Lets pets sense that somebody writes; never what. */
export function useTypingSense(): void {
	useEffect(() => {
		const typed = () => {
			typedAt = performance.now();
		};

		document.addEventListener("input", typed, true);

		return () => {
			document.removeEventListener("input", typed, true);
		};
	}, []);
}

function isNight(): boolean {
	const hour = new Date().getHours();

	return hour >= 22 || hour < 6;
}

function between([least, most]: readonly [number, number]): number {
	return least + Math.random() * (most - least);
}

export function anyOf<T>(all: readonly T[] | undefined): T | undefined {
	return all?.[Math.floor(Math.random() * all.length)];
}
