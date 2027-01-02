// How a pet gets from one ground to another: which it can hop to, drop down to, or reach up the sidebar's edge.
import type { Ground, Grounds } from "./walk.ts";

const REACH = 240;
const UP = 130;
const MOST = 8;

/** Walk to `x`, climb to `climbs` if it says so, then jump to `to`. */
export interface Pass {
	readonly x: number;
	readonly climbs?: number;
	readonly to: Ground;
	readonly toX: number;
}

/** The shortest way from `from` to `goal` over `ledges`; `undefined` when there is none. */
export function routeTo(
	from: Ground,
	goal: Ground,
	{ rail, box }: Grounds,
	ledges: readonly Ground[],
	width: number,
): readonly Pass[] | undefined {
	const all = [...(rail === undefined ? [] : [rail]), box, ...ledges];
	const seen = new Set([from.name]);
	let ways: readonly { readonly at: Ground; readonly passes: readonly Pass[] }[] = [{ at: from, passes: [] }];

	for (let far = 0; far < MOST && ways.length > 0; far++) {
		const next: { readonly at: Ground; readonly passes: readonly Pass[] }[] = [];

		for (const { at, passes } of ways) {
			const near = all
				.filter(({ name }) => !seen.has(name))
				.flatMap((to) => passBetween(at, to, rail, width) ?? [])
				.sort((a, b) => Math.abs(a.x - a.toX) - Math.abs(b.x - b.toX));

			for (const pass of near) {
				if (pass.to.name === goal.name) {
					return [...passes, pass];
				}

				seen.add(pass.to.name);
				next.push({ at: pass.to, passes: [...passes, pass] });
			}
		}

		ways = next;
	}

	return undefined;
}

function passBetween(from: Ground, to: Ground, rail: Ground | undefined, width: number): Pass | undefined {
	const [first, last] = [from.left, from.right - width];
	const [toFirst, toLast] = [to.left, to.right - width];
	const x = clamp((toFirst + toLast) / 2, first, last);
	const toX = clamp(x, toFirst, toLast);
	const up = to.bottom - from.bottom;
	const isFloor = from.name === "rail" && (to.name === "box" || to.name === "window");
	const isBack = to.name === "rail" && (from.name === "box" || from.name === "window");

	if (isFloor || isBack || (Math.abs(x - toX) <= REACH && up <= UP)) {
		return { x, to, toX };
	}

	const edge = rail === undefined ? 0 : rail.right - width;
	const fromEdge = clamp(edge, toFirst, toLast);

	return rail !== undefined && from.name === "rail" && up > 0 && Math.abs(fromEdge - edge) <= REACH
		? { x: edge, climbs: to.bottom, to, toX: fromEdge }
		: undefined;
}

/** `value` within `least` and `most`; `least` where there is no room between them. */
export function clamp(value: number, least: number, most: number): number {
	return Math.min(Math.max(value, least), Math.max(least, most));
}
