// How a pet gets from where it is to where it should be: along the sidebar's foot, with a hop onto the message box.
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { Mood } from "./pet.ts";

const SPEED = 0.2;
const HOP_MS = 660;
const TICK_MS = 500;
const RAIL_LEAST = 200;

/** A line a pet can stand on, in the window. */
export interface Ground {
	readonly name: "rail" | "box" | "window";
	readonly left: number;
	readonly right: number;
	/** From the window's lower edge. */
	readonly bottom: number;
}

/** Where a pet is, or is on its way to for `ms`. */
export interface Step {
	readonly x: number;
	readonly bottom: number;
	readonly ground: Ground["name"];
	readonly mood: Mood;
	readonly left: boolean;
	readonly ms: number;
}

export interface Goal {
	readonly ground: Ground;
	readonly x: number;
	readonly mood: Mood;
}

export interface Grounds {
	/** The sidebar's foot; none when it is folded or the page has none. */
	readonly rail: Ground | undefined;
	/** The message box, or the window's lower edge on a page without one. */
	readonly box: Ground;
}

/** The grounds as they are now. Pi has no API for where its parts are, so they are looked at now and then. */
export function useGrounds(): Grounds {
	const [grounds, setGrounds] = useState(measured);

	useEffect(() => {
		const look = () => {
			setGrounds((before) => {
				const now = measured();

				return JSON.stringify(now) === JSON.stringify(before) ? before : now;
			});
		};

		const timer = setInterval(look, TICK_MS);
		window.addEventListener("resize", look);

		return () => {
			clearInterval(timer);
			window.removeEventListener("resize", look);
		};
	}, []);

	return grounds;
}

function measured(): Grounds {
	const foot = shown(document.querySelector("[data-coding-rail-foot]"));
	const editor = document.querySelector("[contenteditable=true]");
	const box = shown(editor?.closest("form") ?? editor);

	const from = (rect: DOMRect, name: Ground["name"]): Ground => ({
		name,
		left: Math.round(rect.left),
		right: Math.round(rect.right),
		bottom: Math.round(window.innerHeight - rect.top),
	});

	const rail = foot === undefined || foot.width < RAIL_LEAST ? undefined : from(foot, "rail");

	return {
		rail,
		box:
			box === undefined
				? { name: "window", left: rail?.right ?? 0, right: window.innerWidth, bottom: 8 }
				: from(box, "box"),
	};
}

function shown(element: Element | null | undefined): DOMRect | undefined {
	const rect = element?.checkVisibility() === true ? element.getBoundingClientRect() : undefined;

	return rect === undefined || rect.width === 0 || rect.right <= 0 || rect.top >= window.innerHeight
		? undefined
		: rect;
}

/** The steps from `at` to `goal`, for a pet `width` wide. */
export function journey(at: Step, goal: Goal, grounds: Grounds, width: number): readonly Step[] {
	const steps: Step[] = [];
	let now = at;

	const go = (x: number, bottom: number, ground: Ground["name"], mood: Mood): void => {
		const ms = mood === "hop" ? HOP_MS : Math.round(Math.abs(x - now.x) / SPEED);

		if (ms > 0) {
			now = { x, bottom, ground, mood, left: x < now.x, ms };
			steps.push(now);
		}
	};

	const { rail, box } = grounds;

	if (at.ground !== goal.ground.name && rail !== undefined) {
		const railEnd = rail.right - width;

		if (goal.ground.name === "rail") {
			go(box.left, box.bottom, box.name, "walk");
			go(railEnd, rail.bottom, "rail", "hop");
		} else {
			go(railEnd, rail.bottom, "rail", "walk");
			go(box.left, box.bottom, box.name, "hop");
		}
	}

	go(goal.x, goal.ground.bottom, goal.ground.name, "walk");

	return [
		...steps,
		{ ...now, x: goal.x, bottom: goal.ground.bottom, ground: goal.ground.name, mood: goal.mood, ms: 0 },
	];
}

/** Where a pet is, and what keeps it standing where somebody reaches for it. */
interface Walk {
	readonly step: Step;
	readonly standStill: (x: number) => void;
}

/** Walks a pet to `goal` whenever it changes; without `from` it appears there. */
export function useWalk(goal: Goal, grounds: Grounds, width: number, from?: Goal): Walk {
	const isStill = useStill();
	const [step, setStep] = useState(() => standing(from ?? goal));
	const last = useRef(step);
	const timers = useRef<readonly ReturnType<typeof setTimeout>[]>([]);
	const { ground, x, mood } = goal;

	useEffect(() => {
		const end = standing({ ground, x, mood });
		const isHere = last.current.ground === ground.name && last.current.x === x;

		const steps =
			isStill || isHere || document.hidden ? [] : journey(last.current, { ground, x, mood }, grounds, width);

		let at = 0;

		const show = (next: Step) => {
			last.current = next;
			setStep(next);
		};

		timers.current = (steps.length === 0 ? [{ ...end, left: isHere && last.current.left }] : steps).map((next) => {
			const timer = setTimeout(show, at, next);
			at += next.ms;

			return timer;
		});

		return () => {
			timers.current.forEach(clearTimeout);
		};
	}, [ground, x, mood, grounds, width, isStill]);

	return {
		step,
		standStill: (now) => {
			timers.current.forEach(clearTimeout);
			last.current = { ...last.current, x: now, mood: "calm", ms: 0 };
			setStep(last.current);
		},
	};
}

function standing({ ground, x, mood }: Goal): Step {
	return { x, bottom: ground.bottom, ground: ground.name, mood, left: false, ms: 0 };
}

const STILL = "(prefers-reduced-motion: reduce)";

/** Whether the person wants less motion. */
export function useStill(): boolean {
	return useSyncExternalStore(
		(changed) => {
			const query = window.matchMedia(STILL);
			query.addEventListener("change", changed);

			return () => {
				query.removeEventListener("change", changed);
			};
		},
		() => window.matchMedia(STILL).matches,
	);
}
