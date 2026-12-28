// What a pet sees of the page: the things that look like things, such as messages, code and cards, each a ledge to
// stand on. The page is looked at when a pet wants to go somewhere, and the one ledge it is on is watched.
import { useCallback, useEffect, useRef, useState } from "react";
import type { Place } from "../contract.ts";
import type { Ground } from "./walk.ts";

const LEAST_WIDE = 1.2;
const LEAST_HIGH = 14;
/** How much of a pet's picture it fills when it doesn't jump. */
const HEADROOM = 0.7;
const TRIES = 7;
const WATCH_MS = 250;
const LEDGE = "ledge-";
const RAIL = "[data-coding-sidebar]";
const ROW = "[data-coding-item]";

const NOT_A_LEDGE =
	"[data-pets], [data-coding-rail-foot], [data-composer-field], form, button, [aria-hidden=true], [role=dialog], [class*=skeleton]";

const WRITES = "[contenteditable=true]";
const IN_USE = "button, a, input, textarea, select, svg, img, canvas, video, iframe, [contenteditable=true]";

/** A pet's size on the page. */
export interface Size {
	readonly width: number;
	readonly height: number;
}

interface Ledge {
	readonly element: Element;
	readonly ground: Ground;
}

interface Seat {
	readonly element: Element;
	readonly ground: Ground;
	/** From the ledge's left end. */
	readonly offset: number;
}

export interface World {
	/** The ledge the pet is on or on its way to. */
	readonly seat: Seat | undefined;
	/** Every ledge now. */
	readonly look: () => readonly Ground[];
	/** Picks a ledge of a kind; whether there is one. Only a pet that was told may cover something, if it must. */
	readonly seek: (where: Aloft, isTold: boolean) => boolean;
	/** Picks the ledge right under a spot, if there is one. */
	readonly settleUnder: (x: number, y: number) => Seat | undefined;
	/** Walks to another spot of the ledge it is on; whether there is one. */
	readonly pace: () => boolean;
	/** Goes to a side of the pet that stands at `x` on the ledge of this name; whether there is room. */
	readonly join: (name: string, x: number) => boolean;
	readonly leave: () => void;
}

/** The places that aren't a pet's own floors. */
export type Aloft = Exclude<Place, "box" | "home" | "corner">;

const names = new WeakMap<Element, string>();
let named = 0;

/** Whether a ground is a ledge, which comes and goes, and not one of a pet's own floors. */
export function isLedge(name: string): boolean {
	return name.startsWith(LEDGE);
}

export function useWorld({ width, height }: Size): World {
	const [seat, setSeat] = useState<Seat>();
	const last = useRef<Element>(undefined);
	const seated = seat?.element;

	useEffect(() => {
		if (seated === undefined) {
			return undefined;
		}

		let frame = 0;

		const watch = () => {
			cancelAnimationFrame(frame);

			frame = requestAnimationFrame(() => {
				setSeat((before) => {
					if (before?.element !== seated) {
						return before;
					}

					const ground = groundOf(seated, height);
					const { ground: was, offset } = before;

					if (ground === undefined || !isSeen(seated, ground, offset + width / 2)) {
						return undefined;
					}

					return ground.left === was.left && ground.right === was.right && ground.bottom === was.bottom
						? before
						: {
								element: seated,
								ground,
								offset: Math.min(offset, Math.max(0, ground.right - ground.left - width)),
							};
				});
			});
		};

		const timer = setInterval(watch, WATCH_MS);
		document.addEventListener("scroll", watch, { capture: true, passive: true });
		window.addEventListener("resize", watch);

		return () => {
			cancelAnimationFrame(frame);
			clearInterval(timer);
			document.removeEventListener("scroll", watch, { capture: true });
			window.removeEventListener("resize", watch);
		};
	}, [seated, width, height]);

	const sit = useCallback((ledge: Ledge, offset: number) => {
		last.current = ledge.element;
		setSeat({ ...ledge, offset });
	}, []);

	return {
		seat,
		look: useCallback(() => ledges({ width, height }).map(({ ground }) => ground), [width, height]),
		seek: (where, isTold) => {
			const all = ledges({ width, height }).filter(
				({ element }) => where === "top" || where === "around" || isInRail(element) === (where === "sessions"),
			);

			const others = all.filter(({ element }) => element !== last.current);
			const open = isTold && others.length === 0 ? all : others;

			const sorted =
				where === "top" || where === "sessions"
					? open.toSorted((a, b) => b.ground.bottom - a.ground.bottom)
					: shuffled(open);

			const free = sorted.find(({ ground }) => freeSpot(ground, { width, height }) !== undefined);
			const best = free ?? (isTold ? sorted[0] : undefined);

			if (best !== undefined) {
				const { left, right } = best.ground;
				sit(best, freeSpot(best.ground, { width, height }) ?? right - left - width);
			}

			return best !== undefined;
		},
		settleUnder: (x, y) => {
			const [under] = ledges({ width, height })
				.filter(({ ground }) => ground.left <= x && x <= ground.right && window.innerHeight - ground.bottom >= y)
				.sort((a, b) => b.ground.bottom - a.ground.bottom);

			if (under === undefined) {
				return undefined;
			}

			const { left, right } = under.ground;
			const offset = Math.round(Math.min(Math.max(0, x - width / 2 - left), right - left - width));
			sit(under, offset);

			return { ...under, offset };
		},
		pace: () => {
			const offset =
				seat === undefined
					? undefined
					: freeSpot(seat.ground, { width, height }, (one) => Math.abs(one - seat.offset) >= width);

			if (seat === undefined || offset === undefined) {
				return false;
			}

			sit(seat, offset);

			return true;
		},
		join: (name, x) => {
			const ledge = ledges({ width, height }).find(({ ground }) => ground.name === name);

			if (ledge === undefined) {
				return false;
			}

			const { left, right } = ledge.ground;
			const offset = [x + width, x - width].find((one) => one >= left && one + width <= right);

			if (offset !== undefined) {
				sit(ledge, Math.round(offset - left));
			}

			return offset !== undefined;
		},
		leave: useCallback(() => {
			setSeat(undefined);
		}, []),
	};
}

function ledges({ width, height }: Size): readonly Ledge[] {
	const found: Ledge[] = [];

	for (const element of document.body.querySelectorAll("*")) {
		const rect = element.getBoundingClientRect();

		if (rect.width < width * LEAST_WIDE || rect.height < LEAST_HIGH || rect.top < height * HEADROOM) {
			continue;
		}

		const isThing = element.matches(ROW) || isPainted(element);

		const ground =
			isThing && element.closest(NOT_A_LEDGE) === null && element.querySelector(WRITES) === null
				? groundOf(element, height)
				: undefined;

		if (ground !== undefined && isSeen(element, ground, (ground.right - ground.left) / 2)) {
			found.push({ element, ground });
		}
	}

	return found;
}

/** Where to stand on `element`; nowhere when there is no room above it or it is off the page. */
function groundOf(element: Element, height: number): Ground | undefined {
	const { left, right, top } = element.getBoundingClientRect();

	if (!element.checkVisibility({ opacityProperty: true, visibilityProperty: true })) {
		return undefined;
	}

	if (top < height * HEADROOM || top > window.innerHeight - LEAST_HIGH) {
		return undefined;
	}

	const name = names.get(element) ?? `${LEDGE}${String(++named)}`;
	names.set(element, name);

	return {
		name,
		left: Math.round(left),
		right: Math.round(right),
		bottom: Math.round(window.innerHeight - top),
	};
}

/** Whether a person can tell where `element` begins: it has a line or a colour of its own. */
function isPainted(element: Element): boolean {
	const { borderTopStyle, borderTopWidth, borderTopColor, backgroundColor } = getComputedStyle(element);
	const hasLine = borderTopStyle !== "none" && Number.parseFloat(borderTopWidth) > 0 && isOpaque(borderTopColor);

	return hasLine || isOpaque(backgroundColor);
}

function isInRail(element: Element): boolean {
	return element.closest(RAIL) !== null;
}

function isOpaque(colour: string): boolean {
	return colour !== "transparent" && !/(?:\/|rgba\(.*,)\s*0(?:\.0+)?%?\s*\)$/.test(colour);
}

function isSeen(element: Element, { left, bottom }: Ground, across: number): boolean {
	const [top] = document
		.elementsFromPoint(left + across, window.innerHeight - bottom + 2)
		.filter((one) => one.closest("[data-pets]") === null);

	return top !== undefined && (element.contains(top) || top.contains(element));
}

/** A spot on `ground`, from its left end, where a pet covers neither words nor anything to press. */
function freeSpot(
	{ left, right, bottom }: Ground,
	{ width, height }: Size,
	isWanted: (offset: number) => boolean = () => true,
): number | undefined {
	const room = right - left - width;
	const floor = window.innerHeight - bottom;

	return shuffled(Array.from({ length: TRIES }, (_try, at) => Math.round((room * at) / (TRIES - 1)))).find(
		(offset) =>
			isWanted(offset) &&
			[0.2, 0.35, 0.5, 0.65, 0.8].every((across) =>
				[0.06, 0.18, 0.3, 0.42, 0.54, 0.64].every((up) =>
					isBare(left + offset + width * across, floor - height * up),
				),
			),
	);
}

function isBare(x: number, y: number): boolean {
	const [top] = document.elementsFromPoint(x, y).filter((one) => one.closest("[data-pets]") === null);

	if (top?.closest(IN_USE) !== null) {
		return false;
	}

	for (const node of top.childNodes) {
		if (node instanceof Text && node.data.trim() !== "") {
			const words = document.createRange();
			words.selectNodeContents(node);

			if (Array.from(words.getClientRects()).some((line) => isIn(line, x, y))) {
				return false;
			}
		}
	}

	return true;
}

function isIn({ left, right, top, bottom }: DOMRect, x: number, y: number): boolean {
	return left - 8 <= x && x <= right + 8 && top <= y && y <= bottom;
}

function shuffled<T>(all: readonly T[]): readonly T[] {
	return all
		.map((one) => ({ one, at: Math.random() }))
		.sort((a, b) => a.at - b.at)
		.map(({ one }) => one);
}
