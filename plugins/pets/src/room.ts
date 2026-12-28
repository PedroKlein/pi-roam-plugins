// Whether a pet stands in the way: over a button or a field somebody may want to press.
import { isSame } from "./pet.ts";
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

/** Where the other pets on the ground of this name stand; `isFirst` for those before `own` on the page. */
export function othersOn(
	own: Element | null,
	ground: string,
): readonly { readonly x: number; readonly isFirst: boolean }[] {
	return [...document.querySelectorAll<HTMLElement>("[data-pet]")]
		.filter((other) => own !== null && other !== own && other.dataset["ground"] === ground)
		.map((other) => ({
			x: other.getBoundingClientRect().left,
			isFirst: ((own?.compareDocumentPosition(other) ?? 0) & Node.DOCUMENT_POSITION_PRECEDING) !== 0,
		}));
}

/** The spot nearest to `at` that is in nobody's way, from 0 to 1 of the first `reach` of `ground`. */
export function freeSpot(
	ground: Ground,
	reach: number,
	at: number,
	pet: Pet,
	isWanted: (x: number) => boolean,
): number | undefined {
	return Array.from({ length: SPOTS + 1 }, (_spot, index) => index / SPOTS)
		.sort((a, b) => Math.abs(a - at) - Math.abs(b - at))
		.find((spot) => isWanted(ground.left + spot * reach) && isOutOfTheWay(ground, ground.left + spot * reach, pet));
}

/** A pet on the page, by name. */
export function petOnPage(name: string): HTMLElement | undefined {
	return [...document.querySelectorAll<HTMLElement>("[data-pet]")].find(({ dataset }) =>
		isSame(dataset["pet"] ?? "", name),
	);
}
