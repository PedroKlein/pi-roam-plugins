// How a pet gets from where it is to where it should be: it lands before it leaves, walks to the edge, hops over, and
// always goes on from where it really is, also when it is called away halfway.
import { type RefObject, useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import type { Mood, Pet } from "./pet.ts";
import { cycleOf } from "./sprite.tsx";

const SPEED = 0.2;
const HOP_HIGH = 34;
const FALL = 0.0025;
const BEAT_MS = 200;
const FRAME_MOST_MS = 50;
const TICK_MS = 250;
const RAIL_LEAST = 200;
/** What it stands on moves this little when the message box gets a line more; further away it hops after it. */
const CARRIED = 60;

/** A line a pet can stand on, in the window. */
export interface Ground {
	readonly name: "rail" | "box" | "window";
	readonly left: number;
	readonly right: number;
	/** From the window's lower edge. */
	readonly bottom: number;
}

interface Spot {
	readonly x: number;
	readonly bottom: number;
}

export interface Goal {
	readonly ground: Ground;
	readonly x: number;
	readonly mood: Mood;
	/** Looks to the left; as it came without. */
	readonly left?: boolean | undefined;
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
		let last = "";

		const look = () => {
			const now = measured();
			const is = JSON.stringify(now);
			// A page that loads has no message box for a moment, and a folding sidebar is neither open nor folded.
			const isSure = is === last;
			last = is;

			setGrounds((before) => {
				const isAlike =
					now.box.name === before.box.name && (now.rail === undefined) === (before.rail === undefined);

				return JSON.stringify(before) === is || !(isAlike || isSure) ? before : now;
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
	const foot = rectOf(document.querySelector("[data-coding-rail-foot]"));
	const editor = document.querySelector("[contenteditable=true]");
	const box = rectOf(editor?.closest("form") ?? editor);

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

function rectOf(element: Element | null | undefined): DOMRect | undefined {
	const rect = element?.checkVisibility() === true ? element.getBoundingClientRect() : undefined;

	return rect === undefined || rect.width === 0 || rect.right <= 0 || rect.top >= window.innerHeight
		? undefined
		: rect;
}

/** One thing after the other on its way. */
interface Leg {
	readonly kind: "stand" | "walk" | "hop" | "fall";
	readonly to: Spot;
	readonly ground: Ground["name"];
	readonly mood: Mood;
	readonly left: boolean;
	readonly ms: number;
}

/** What a pet looks like while it goes, and whether it is where it should be. */
interface Shown {
	readonly ground: Ground["name"];
	readonly mood: Mood;
	readonly left: boolean;
	readonly isThere: boolean;
}

interface Walk {
	readonly shown: Shown;
	/** The element that moves. */
	readonly body: RefObject<HTMLDivElement | null>;
	/** Keeps it standing where somebody reaches for it. */
	readonly standStill: () => void;
	/** Holds it at a spot, off the ground. */
	readonly carry: (to: Spot) => void;
	/** Lets it fall from there onto `ground`. */
	readonly drop: (ground: Ground, x: number) => void;
}

interface Going extends Shown {
	readonly spot: Spot;
	readonly moodAt: number;
	readonly from: Spot;
	readonly since: number;
	readonly legs: readonly Leg[];
	readonly isCarried: boolean;
}

const HOLDS: ReadonlySet<Mood> = new Set(["work", "read", "sleep", "ask"]);
const JUMPS: ReadonlySet<Mood> = new Set(["hop", "done"]);

/** Takes a `pet` that is `width` wide to `goal` whenever that changes; without `from` it appears there. */
export function useWalk(pet: Pet, goal: Goal, grounds: Grounds, width: number, from?: Goal): Walk {
	const isStill = useStill();
	const body = useRef<HTMLDivElement>(null);
	const [start] = useState(() => standing(from ?? goal));
	const going = useRef(start);
	const [shown, setShown] = useState<Shown>(start);
	const frame = useRef(0);
	const known = useRef(grounds);
	const { ground, x, mood, left } = goal;

	const place = useCallback(() => {
		const { spot } = going.current;
		body.current?.style.setProperty("inset-inline-start", `${String(Math.round(spot.x))}px`);
		body.current?.style.setProperty("inset-block-end", `${String(Math.round(spot.bottom))}px`);
	}, []);

	const go = useCallback(() => {
		cancelAnimationFrame(frame.current);

		let last = performance.now();

		const move = () => {
			const now = performance.now();
			// While the page is too busy to draw, the pet waits instead of catching up in one leap.
			const missed = Math.max(0, now - last - FRAME_MOST_MS);
			last = now;
			going.current = after({ ...going.current, since: going.current.since + missed }, now);
			place();
			const { ground: on, mood: looks, left: isLeft, isThere } = going.current;

			setShown((before) =>
				before.ground === on && before.mood === looks && before.left === isLeft && before.isThere === isThere
					? before
					: { ground: on, mood: looks, left: isLeft, isThere },
			);

			if (going.current.legs.length > 0) {
				frame.current = requestAnimationFrame(move);
			}
		};

		move();
	}, [place]);

	useLayoutEffect(() => {
		place();
	}, [place]);

	useEffect(() => {
		const next = { ground, x, mood, left };
		const isMoved = known.current !== grounds;
		known.current = grounds;

		if (going.current.isCarried) {
			return;
		}

		going.current =
			isStill || document.hidden ? standing(next) : planned(going.current, next, { grounds, isMoved, width, pet });

		go();
	}, [ground, x, mood, left, grounds, width, pet, isStill, go]);

	useEffect(
		() => () => {
			cancelAnimationFrame(frame.current);
		},
		[],
	);

	const set = (now: Partial<Going>) => {
		going.current = { ...going.current, legs: [], isThere: true, since: performance.now(), ...now };
		go();
	};

	return {
		shown,
		body,
		standStill: () => {
			const [leg] = going.current.legs;

			if (leg?.kind === "walk") {
				set({ mood: "calm" });
			}
		},
		carry: (to) => {
			set({ spot: to, mood: "walk", isCarried: true, isThere: false });
		},
		drop: (onto, to) => {
			const { spot, left: isLeft } = going.current;
			const down = { x: to, bottom: onto.bottom };
			const deep = spot.bottom - onto.bottom;

			const isFall = deep > 0;
			const ms = isFall ? Math.max(150, Math.sqrt((2 * deep) / FALL)) : cycleOf(pet, "hop");

			const leg: Leg = {
				kind: isFall ? "fall" : "hop",
				to: down,
				ground: onto.name,
				mood: "hop",
				left: isLeft,
				ms: isStill ? 0 : ms,
			};

			const since = performance.now();
			const falling = { ...going.current, from: spot, since, isCarried: false, legs: [leg] };
			going.current = planned(falling, goal, { grounds, isMoved: false, width, pet });
			go();
		},
	};
}

function standing({ ground, x, mood, left = false }: Goal): Going {
	const spot = { x, bottom: ground.bottom };
	const now = performance.now();

	return {
		ground: ground.name,
		mood,
		left,
		isThere: true,
		spot,
		moodAt: now,
		from: spot,
		since: now,
		legs: [],
		isCarried: false,
	};
}

/** `going` as it is at `now`. */
function after(going: Going, now: number): Going {
	let { spot, from, since, mood, moodAt, ground, left } = going;
	let { legs } = going;

	for (let [leg] = legs; leg !== undefined; [leg] = legs) {
		moodAt = leg.mood === mood ? moodAt : since;
		({ mood, ground, left } = leg);

		if (now - since < leg.ms) {
			spot = between(from, leg, (now - since) / leg.ms);
			break;
		}

		spot = leg.to;
		from = leg.to;
		since += leg.ms;
		legs = legs.slice(1);
	}

	return {
		...going,
		spot,
		from,
		since,
		mood,
		moodAt,
		ground,
		left,
		legs,
		isThere: legs.length === 0 && !going.isCarried,
	};
}

function between(from: Spot, { kind, to }: Leg, share: number): Spot {
	const down = kind === "fall" ? share ** 2 : share;
	const up = kind === "hop" ? HOP_HIGH * 4 * share * (1 - share) : 0;

	return { x: from.x + (to.x - from.x) * share, bottom: from.bottom + (to.bottom - from.bottom) * down + up };
}

interface Way {
	readonly grounds: Grounds;
	/** What it stands on is somewhere else now. */
	readonly isMoved: boolean;
	readonly width: number;
	readonly pet: Pet;
}

/** `going` on its way to `goal`, from where it is. */
function planned(going: Going, goal: Goal, { grounds, isMoved, width, pet }: Way): Going {
	const now = performance.now();
	const at = after(going, now);
	const [current] = at.legs;
	const isInAir = current?.kind === "hop" || current?.kind === "fall";
	const legs: Leg[] = isInAir ? [current] : [];
	const end = { x: goal.x, bottom: goal.ground.bottom };
	const spot = isMoved && !isInAir && isSameFloor(at.ground, goal.ground.name) ? carried(at, end) : at.spot;
	let last = isInAir ? current.to : spot;
	const start = last;
	let { mood, left } = isInAir ? current : at;
	let ground = isInAir ? current.ground : at.ground;

	const add = (kind: Leg["kind"], to: Spot, on: Ground["name"], looks: Mood, ms: number) => {
		left = kind === "stand" || to.x === last.x ? left : to.x < last.x;
		legs.push({ kind, to, ground: on, mood: looks, left, ms });
		last = to;
		mood = looks;
		ground = on;
	};

	const hop = (to: Spot, on: Ground["name"]) => {
		add("hop", to, on, "hop", cycleOf(pet, "hop"));
	};

	const walk = (x: number) => {
		const far = Math.abs(x - last.x);

		if (far >= 1) {
			const stride = strideOf(pet);

			add(
				"walk",
				{ x, bottom: last.bottom },
				ground,
				"walk",
				Math.max(1, Math.round(far / SPEED / stride)) * stride,
			);
		}
	};

	const isGoing = ground !== goal.ground.name || Math.abs(last.x - end.x) >= 1 || last.bottom !== end.bottom;

	if (!isInAir && JUMPS.has(mood) && (isGoing || mood !== goal.mood || left !== (goal.left ?? left))) {
		const cycle = cycleOf(pet, mood);
		add("stand", last, ground, mood, cycle - ((now - at.moodAt) % cycle));
	}

	if (HOLDS.has(mood) && (isGoing || (mood !== goal.mood && goal.mood !== "calm"))) {
		add("stand", last, ground, "calm", BEAT_MS);
	}

	if (isSameFloor(ground, goal.ground.name)) {
		if (last.bottom !== end.bottom || ground !== goal.ground.name) {
			hop(
				{ x: Math.min(Math.max(last.x, goal.ground.left), goal.ground.right - width), bottom: end.bottom },
				goal.ground.name,
			);
		}
	} else if (grounds.rail !== undefined) {
		const { rail, box } = grounds;
		const railEnd = { x: rail.right - width, bottom: rail.bottom };
		const boxStart = { x: box.left, bottom: box.bottom };

		if (goal.ground.name === "rail") {
			walk(boxStart.x);
			hop(railEnd, "rail");
		} else {
			walk(railEnd.x);
			hop(boxStart, box.name);
		}
	} else {
		hop({ x: goal.ground.left, bottom: end.bottom }, goal.ground.name);
	}

	walk(end.x);

	if (HOLDS.has(goal.mood) && mood !== goal.mood && mood !== "calm") {
		add("stand", last, ground, "calm", BEAT_MS);
	}

	const isTurning = goal.left !== undefined && goal.left !== left;

	if (mood !== goal.mood || isTurning) {
		legs.push({ kind: "stand", to: end, ground, mood: goal.mood, left: goal.left ?? left, ms: 0 });
	}

	return {
		...at,
		spot,
		legs,
		...(isInAir ? {} : { from: start, since: now }),
		isThere: legs.length === 0,
	};
}

function isSameFloor(one: Ground["name"], other: Ground["name"]): boolean {
	return (one === "rail") === (other === "rail");
}

/** Where a pet is once what it stands on has moved under it; still there if that went too far. */
function carried({ spot, legs }: Going, end: Spot): Spot {
	if (Math.abs(end.bottom - spot.bottom) >= CARRIED) {
		return spot;
	}

	return legs.length > 0 || Math.abs(end.x - spot.x) >= CARRIED ? { x: spot.x, bottom: end.bottom } : end;
}

/** How long its steps are, so that it never stops with a foot in the air. */
function strideOf(pet: Pet): number {
	const isWhole = "sheet" in pet || pet.gait === "hop" || pet.gait === "roll";

	return cycleOf(pet, "walk") / (isWhole ? 1 : 2);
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
