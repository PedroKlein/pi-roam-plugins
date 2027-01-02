// How a pet gets from where it is to where it should be: it lands before it leaves, walks to the edge, hops over, and
// always goes on from where it really is, also when it is called away halfway.
import { type RefObject, useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import type { Mood, Pet } from "./pet.ts";
import { routeTo } from "./route.ts";
import { cycleOf } from "./sprite.tsx";
import { isLedge } from "./world.ts";

const SPEED = 0.2;
const HURRY = 2;
const HOP_HIGH = 34;
const FALL = 0.0025;
const CLIMB = 0.11;
/** Further down than this it falls instead of hopping. */
const FAR_DOWN = 60;
const BEAT_MS = 200;
const FRAME_MOST_MS = 50;
const TICK_MS = 250;
const GONE_MS = 1500;
const RAIL_LEAST = 200;
const NOTE_ROOM = 300;
/** What it stands on moves this little when the message box gets a line more; further away it hops after it. */
const CARRIED = 60;

/** A line a pet can stand on, in the window. */
export interface Ground {
	/** `rail`, `box` or `window`, or the name of a ledge (see `world.ts`). */
	readonly name: string;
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
	/** The ledges there are now, to find a way over them. */
	readonly look?: (() => readonly Ground[]) | undefined;
	readonly isHurried?: boolean;
}

export interface Grounds {
	/** The sidebar's foot; none when it is folded or the page has none. */
	readonly rail: Ground | undefined;
	/** The message box, or the window's lower edge on a page without one. */
	readonly box: Ground;
}

/**
 * The grounds as they are now; `undefined` while the page loads. Pi has no API for where its parts are, so they are
 * looked at now and then, and the message box is watched as it grows.
 */
export function useGrounds(): Grounds | undefined {
	const [grounds, setGrounds] = useState<Grounds>();

	useEffect(() => {
		const from = Date.now();
		let goneAt: number | undefined;
		let watched: Element | undefined;

		const look = () => {
			const element = boxNow();

			if (element !== watched) {
				observer.disconnect();
				watched = element;

				if (element !== undefined) {
					observer.observe(element);
				}
			}

			const now = measured(element);
			const hasBox = now.box.name === "box";
			goneAt = hasBox ? undefined : (goneAt ?? Date.now());
			// A page that loads or changes has no message box for a moment.
			const isSure = hasBox || Date.now() - (goneAt ?? from) >= GONE_MS;

			setGrounds((before) => {
				const next = isSure || before === undefined ? now : { ...now, box: before.box };

				return (before === undefined && !isSure) || JSON.stringify(next) === JSON.stringify(before) ? before : next;
			});
		};

		const observer = new ResizeObserver(look);
		const timer = setInterval(look, TICK_MS);
		window.addEventListener("resize", look);
		look();

		return () => {
			observer.disconnect();
			clearInterval(timer);
			window.removeEventListener("resize", look);
		};
	}, []);

	return grounds;
}

function boxNow(): Element | undefined {
	const editor = document.querySelector("[contenteditable=true]");

	return editor?.closest("[data-composer-field], form") ?? editor ?? undefined;
}

function measured(element: Element | undefined): Grounds {
	const foot = rectOf(document.querySelector("[data-coding-rail-foot]"));
	const box = rectOf(element);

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
	readonly kind: "stand" | "walk" | "climb" | "hop" | "fall";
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
	readonly isClimbing: boolean;
	readonly isThere: boolean;
}

/** Roughly where a pet is in the window, to know where there is room for what it says. */
interface Area {
	readonly isRight: boolean;
	/** Has no room for a note above it. */
	readonly isHigh: boolean;
}

interface Walk {
	readonly shown: Shown & Area;
	/** The element that moves. */
	readonly body: RefObject<HTMLDivElement | null>;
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

interface WalkOptions {
	/** Where it comes from; without, it appears where it should be. */
	readonly from?: Goal;
	/** Stands still, such as where somebody reaches for it, and goes on afterwards. */
	readonly isHeld?: boolean;
}

/** Takes a `pet` that is `width` wide to `goal` whenever that changes. */
export function useWalk(
	pet: Pet,
	goal: Goal,
	grounds: Grounds,
	width: number,
	{ from, isHeld = false }: WalkOptions = {},
): Walk {
	const isStill = useStill();
	const body = useRef<HTMLDivElement>(null);
	const [start] = useState(() => standing(from ?? goal));
	const going = useRef(start);
	const [shown, setShown] = useState(() => shownOf(start));
	const frame = useRef(0);
	const known = useRef({ grounds, ground: goal.ground });
	const { ground, x, mood, left, look, isHurried = false } = goal;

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
			const next = shownOf(going.current);

			setShown((before) =>
				JSON.stringify(Object.values(next)) === JSON.stringify(Object.values(before)) ? before : next,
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
		const next = { ground, x, mood, left, look, isHurried };
		const was = known.current;
		const isMoved = was.grounds !== grounds;
		known.current = { grounds, ground };

		if (going.current.isCarried) {
			return;
		}

		if (isHeld && !isStill) {
			going.current = held(after(ridden(going.current, was.ground, ground), performance.now()), next);
			go();

			return;
		}

		going.current =
			isStill || document.hidden
				? standing(next)
				: planned(isLedge(ground.name) ? ridden(going.current, was.ground, ground) : going.current, next, {
						grounds,
						isMoved,
						width,
						pet,
					});

		go();
	}, [ground, x, mood, left, look, isHurried, grounds, width, pet, isStill, isHeld, go]);

	useEffect(
		() => () => {
			cancelAnimationFrame(frame.current);
		},
		[],
	);

	const set = (now: Partial<Going>) => {
		going.current = {
			...going.current,
			legs: [],
			isClimbing: false,
			isThere: true,
			since: performance.now(),
			...now,
		};

		go();
	};

	return {
		shown,
		body,
		carry: (to) => {
			set({ spot: to, mood: "walk", isCarried: true, isThere: false });
		},
		drop: (onto, to) => {
			const { spot, left: isLeft } = going.current;
			const down = { x: to, bottom: onto.bottom };
			const deep = spot.bottom - onto.bottom;

			const isFall = deep > 0;
			const ms = isFall ? fallMs(deep) : cycleOf(pet, "hop");

			const leg: Leg = {
				kind: isFall ? "fall" : "hop",
				to: down,
				ground: onto.name,
				mood: "hop",
				left: isLeft,
				ms: isStill ? 0 : ms,
			};

			const since = performance.now();
			const falling = { ...going.current, isClimbing: false, from: spot, since, isCarried: false, legs: [leg] };
			going.current = planned(falling, goal, { grounds, isMoved: false, width, pet });
			go();
		},
	};
}

function shownOf({ ground, mood, left, isClimbing, isThere, spot }: Going): Shown & Area {
	const isRight = spot.x > window.innerWidth / 2;
	const isHigh = window.innerHeight - spot.bottom < NOTE_ROOM;

	return { ground, mood, left, isClimbing, isThere, isRight, isHigh };
}

function standing({ ground, x, mood, left = false }: Goal): Going {
	const spot = { x, bottom: ground.bottom };
	const now = performance.now();

	return {
		ground: ground.name,
		mood,
		left,
		isClimbing: false,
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
	let isClimbing = false;

	for (let [leg] = legs; leg !== undefined; [leg] = legs) {
		moodAt = leg.mood === mood ? moodAt : since;
		({ mood, ground, left } = leg);
		isClimbing = leg.kind === "climb";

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
		isClimbing: isClimbing && legs.length > 0,
		legs,
		isThere: legs.length === 0 && !going.isCarried,
	};
}

/** `going` without what it can put off: it stops walking, but a jump has to land, and a climber holds on. */
function held(going: Going, { mood, left = going.left }: Pick<Goal, "mood" | "left">): Going {
	const [leg] = going.legs;
	const isInAir = leg?.kind === "hop" || leg?.kind === "fall";

	const rest = isInAir
		? { legs: [leg, { ...leg, kind: "stand", mood, left, ms: 0 } as const] }
		: { legs: [], mood, left };

	return { ...going, ...rest, isThere: !isInAir };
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

	const spot =
		isMoved && !isInAir && !at.isClimbing && isSameFloor(at.ground, goal.ground.name) ? carried(at, end) : at.spot;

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

	const jump = (to: Spot, on: Ground["name"]) => {
		const deep = last.bottom - to.bottom;

		if (deep > FAR_DOWN) {
			add("fall", to, on, "hop", fallMs(deep));
		} else {
			add("hop", to, on, "hop", cycleOf(pet, "hop"));
		}
	};

	const climb = (bottom: number) => {
		add("climb", { x: last.x, bottom }, ground, "walk", Math.max(1, Math.round((bottom - last.bottom) / CLIMB)));
	};

	const walk = (x: number) => {
		const far = Math.abs(x - last.x);

		if (far >= 1) {
			const stride = strideOf(pet);
			const speed = SPEED * (goal.isHurried === true ? HURRY : 1);

			add(
				"walk",
				{ x, bottom: last.bottom },
				ground,
				"walk",
				Math.max(1, Math.round(far / speed / stride)) * stride,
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

	const isElsewhere = ground !== goal.ground.name;
	// Looking reads the whole page, too much for each step of a scroll that only carries it along.
	const ledges = isElsewhere && (isLedge(ground) || isLedge(goal.ground.name)) ? (goal.look?.() ?? []) : [];
	const isLost = isElsewhere && isLedge(ground) && ledges.every(({ name }) => name !== ground);

	if (isLost) {
		const { rail, box } = grounds;
		const floor = rail !== undefined && last.x + width / 2 < rail.right ? rail : box;
		jump({ x: clamp(last.x, floor.left, floor.right - width), bottom: floor.bottom }, floor.name);
	}

	if (ground === goal.ground.name || (isFloor(ground) && isFloor(goal.ground.name))) {
		if (last.bottom !== end.bottom || ground !== goal.ground.name) {
			jump({ x: clamp(last.x, goal.ground.left, goal.ground.right - width), bottom: end.bottom }, goal.ground.name);
		}
	} else {
		const from = [grounds.rail, grounds.box, ...ledges].find((one) => one?.name === ground);
		const passes = from === undefined ? undefined : routeTo(from, goal.ground, grounds, ledges, width);

		for (const { x, climbs, to, toX } of passes ?? []) {
			walk(x);

			if (climbs !== undefined) {
				left = false;
				climb(climbs);
			}

			jump({ x: toX, bottom: to.bottom }, to.name);
		}

		if (passes === undefined) {
			jump({ x: clamp(last.x, goal.ground.left, goal.ground.right - width), bottom: end.bottom }, goal.ground.name);
		}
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

/** What `going` stands on may have moved with it, as a message does when the chat scrolls. */
function ridden(going: Going, was: Ground, is: Ground): Going {
	const [leg] = going.legs;
	const isOnIt = leg === undefined || leg.kind === "stand" || leg.kind === "walk";

	if (was.name !== is.name || going.ground !== is.name || !isOnIt) {
		return going;
	}

	const ride = ({ x, bottom }: Spot) => ({ x: x + is.left - was.left, bottom: bottom + is.bottom - was.bottom });

	return {
		...going,
		spot: ride(going.spot),
		from: ride(going.from),
		legs: going.legs.map((one) => ({ ...one, to: ride(one.to) })),
	};
}

function isFloor(name: string): boolean {
	return name === "box" || name === "window";
}

function isSameFloor(one: string, other: string): boolean {
	return one === other ? !isLedge(one) : isFloor(one) && isFloor(other);
}

function fallMs(deep: number): number {
	return Math.max(150, Math.sqrt((2 * deep) / FALL));
}

function clamp(value: number, least: number, most: number): number {
	return Math.min(Math.max(value, least), Math.max(least, most));
}

/** Where a pet is once what it stands on has moved under it; still there if that went too far. */
function carried({ spot, legs }: Going, end: Spot): Spot {
	// A message box that only grows or shrinks takes along whoever stands on it.
	const isLift = Math.abs(end.x - spot.x) < 1;

	if (!isLift && Math.abs(end.bottom - spot.bottom) >= CARRIED) {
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
