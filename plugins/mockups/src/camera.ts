// Where a canvas looks: moved straight on the element, so a pan draws nothing again; only what follows the zoom does.
import { useState, useSyncExternalStore } from "react";
import type { Area } from "../artifacts/contract.ts";

/** What one press of a key or button zooms by. */
export const ZOOM_STEP = 1.25;

const NEAREST = 3;
const FARTHEST = 0.04;
/** The room around everything, with the tools at the foot. */
const HOME = { left: 56, top: 56, right: 56, bottom: 112 } as const;
/** The first look shows everything, but never so small that no heading can be read. */
const FIRST_FARTHEST = 0.16;

/** The canvas's corner on the screen, and how large its units are drawn. */
interface View {
	readonly x: number;
	readonly y: number;
	readonly k: number;
}

/** A place on the canvas, or in the window onto it. */
export interface Point {
	readonly x: number;
	readonly y: number;
}

interface Size {
	readonly w: number;
	readonly h: number;
}

/** A canvas's view, drawn on `world`. */
export interface Camera {
	readonly now: () => View;
	/** Holds the elements: the window onto the canvas, and what is moved in it. */
	readonly attach: (frame: HTMLElement, world: HTMLElement) => () => void;
	readonly size: () => Size;
	readonly pan: (dx: number, dy: number) => void;
	readonly zoom: (factor: number, at?: Point) => void;
	/**
	 * Shows all of `content`, or its whole width with this `margin` however long it is, until someone moves it. However
	 * far they do, the window's middle stays within it: any edge can be brought there, but none goes farther.
	 */
	readonly fit: (content: Area, margin?: number) => void;
	/** Leaves the view as it is while the window's size changes, until the answer is called. */
	readonly hold: () => () => void;
	/** Shows everything again after someone moved it. */
	readonly showAll: () => void;
	readonly show: (area: Area) => void;
	/** Moves no farther than it takes to see `area`, with `room` pixels free at its right. */
	readonly reveal: (area: Area, room: number) => void;
	readonly area: () => Area;
	/** A point of the window in the canvas's units. */
	readonly toWorld: (point: Point) => Point;
	readonly listen: (hear: () => void) => () => void;
}

export function createCamera(): Camera {
	const listeners = new Set<() => void>();
	let view: View = { x: HOME.left, y: HOME.top, k: 1 };
	let frame: HTMLElement | undefined;
	let world: HTMLElement | undefined;
	let isMoved = false;
	let isHeld = false;
	let everything: { readonly content: Area; readonly margin: number | undefined } | undefined;

	const draw = (): void => {
		if (world !== undefined) {
			world.style.transform = `translate(${String(view.x)}px, ${String(view.y)}px) scale(${String(view.k)})`;
			world.style.setProperty("--k", String(view.k));
		}
	};

	const set = (next: View): void => {
		view = next;
		draw();

		for (const hear of listeners) {
			hear();
		}
	};

	const size = () => ({ w: frame?.clientWidth ?? 0, h: frame?.clientHeight ?? 0 });

	const fitted = (farthest: number): void => {
		const { w, h } = size();

		if (everything === undefined || w === 0 || everything.content.w === 0) {
			return;
		}

		const { content, margin } = everything;

		if (margin === undefined) {
			const { left, top, right, bottom } = HOME;
			const room = { w: w - left - right, h: h - top - bottom };
			const k = Math.max(farthest, Math.min(1, room.w / content.w, room.h / content.h));

			set({
				x: left + Math.max(0, room.w - content.w * k) / 2 - content.x * k,
				y: top + Math.max(0, room.h - content.h * k) / 2 - content.y * k,
				k,
			});
		} else {
			const k = (w - 2 * margin) / content.w;
			set({ x: margin - content.x * k, y: margin - content.y * k, k });
		}
	};

	const kept = (next: View): View => {
		const { w, h } = size();

		if (everything === undefined || w === 0 || everything.content.w === 0) {
			return next;
		}

		const { content, margin = Number.POSITIVE_INFINITY } = everything;

		const within = (at: number, from: number, length: number, room: number): number => {
			const start = Math.min(room / 2, Math.max(Math.min(room / 2 - length * next.k, margin), at + from * next.k));

			return start - from * next.k;
		};

		return { k: next.k, x: within(next.x, content.x, content.w, w), y: within(next.y, content.y, content.h, h) };
	};

	return {
		now: () => view,
		size,
		attach: (inFrame, inWorld) => {
			frame = inFrame;
			world = inWorld;
			draw();

			return () => {
				frame = undefined;
				world = undefined;
			};
		},
		pan: (dx, dy) => {
			isMoved = true;
			set(kept({ ...view, x: view.x + dx, y: view.y + dy }));
		},
		zoom: (factor, at) => {
			const { w, h } = size();
			const { x, y } = at ?? { x: w / 2, y: h / 2 };
			const k = Math.min(NEAREST, Math.max(FARTHEST, view.k * factor));
			isMoved = true;
			set(kept({ k, x: x - ((x - view.x) * k) / view.k, y: y - ((y - view.y) * k) / view.k }));
		},
		fit: (content, margin) => {
			everything = { content, margin };

			if (isHeld) {
				return;
			}

			if (isMoved) {
				set(kept(view));
			} else {
				fitted(FIRST_FARTHEST);
			}
		},
		hold: () => {
			isHeld = true;

			return () => {
				isHeld = false;

				if (!isMoved) {
					fitted(FIRST_FARTHEST);
				}
			};
		},
		showAll: () => {
			isMoved = false;
			fitted(FARTHEST);
		},
		show: (area) => {
			const { w, h } = size();
			const k = Math.min(NEAREST, Math.max(FARTHEST, Math.min(w / area.w, h / area.h)));
			isMoved = true;
			set(kept({ k, x: w / 2 - (area.x + area.w / 2) * k, y: h / 2 - (area.y + area.h / 2) * k }));
		},
		reveal: ({ x, y, w, h }, room) => {
			const whole = size();
			const left = view.x + x * view.k;
			const top = view.y + y * view.k;
			const dx = inside(left, left + w * view.k + room, HOME.left, whole.w - HOME.left);
			const dy = inside(top, top + h * view.k, HOME.top, whole.h - HOME.bottom);

			if (whole.w > 0 && (dx !== 0 || dy !== 0)) {
				isMoved = true;
				set({ ...view, x: view.x + dx, y: view.y + dy });
			}
		},
		area: () => {
			const { w, h } = size();

			return { x: -view.x / view.k, y: -view.y / view.k, w: w / view.k, h: h / view.k };
		},
		toWorld: ({ x, y }) => ({ x: (x - view.x) / view.k, y: (y - view.y) / view.k }),
		listen: (hear) => {
			listeners.add(hear);

			return () => {
				listeners.delete(hear);
			};
		},
	};
}

/** How far to move what lies from `from` to `to` so that it is between `low` and `high`; its start, if it is longer. */
function inside(from: number, to: number, low: number, high: number): number {
	const back = to > high ? high - to : 0;

	return from + back < low ? low - from : back;
}

/** Each page's own camera, which stays where the person left it. */
export function useCameraOf(page: string | undefined): Camera {
	const [cameras] = useState(() => new Map<string | undefined, Camera>());
	const camera = cameras.get(page) ?? createCamera();
	cameras.set(page, camera);

	return camera;
}

/** Where the canvas is, for what has to stay in the window. */
export function useView({ listen, now }: Camera): View {
	return useSyncExternalStore(listen, now);
}

/** How large the canvas is drawn, for what follows it. */
export function useZoom({ listen, now }: Camera): number {
	return useSyncExternalStore(listen, () => now().k);
}
