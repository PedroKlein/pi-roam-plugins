// Whether a pet stands in the way: over a button or a field somebody may want to press.
import type { Ground } from "./walk.ts";

const IN_USE = "button, a, input, textarea, select, [role=button], [contenteditable=true]";
const SPOTS = 12;

interface Pet {
	readonly width: number;
	readonly height: number;
}

/** Whether nothing to press is under a pet that stands on `ground` at `x`. */
export function isOutOfTheWay(ground: Ground, x: number, { width, height }: Pet): boolean {
	const floor = window.innerHeight - ground.bottom;

	return [0.25, 0.5, 0.75].every((across) =>
		[0.1, 0.35, 0.6].every((up) =>
			document
				.elementsFromPoint(x + width * across, floor - height * up)
				.every((one) => one.closest("[data-pets]") !== null || !one.matches(IN_USE)),
		),
	);
}

/** The spot nearest to `at` that is in nobody's way, from 0 to 1 of the first `reach` of `ground`. */
export function freeSpot(ground: Ground, reach: number, at: number, pet: Pet): number | undefined {
	return Array.from({ length: SPOTS + 1 }, (_spot, index) => index / SPOTS)
		.sort((a, b) => Math.abs(a - at) - Math.abs(b - at))
		.find((spot) => isOutOfTheWay(ground, ground.left + spot * reach, pet));
}
