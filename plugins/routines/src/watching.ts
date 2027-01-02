// What is new in a list that is read again and again, and what of it a routine comes for.
import { arr, int, obj, str } from "@earendil-works/pi-roam/v1";
import type { Start } from "../contract.ts";

/** One thing in the list. */
export interface Item {
	/** Tells it from the others. The same thing changed has another. */
	readonly key: string;
	readonly title: string;
	readonly text: string;
	/** When it came to be; 0 when nothing says. */
	readonly at: number;
}

/** One that was there, and how many looks ago it was there last. */
interface Known {
	readonly key: string;
	readonly gone: number;
}

/** Looks an item may be missing before it counts as new again: a search can lose one for a moment. */
const LOOKS = 5;
const KNOWN_MAX = 1000;

/**
 * What of `items` wasn't there before, and what is known now. In a list that was cut off (`full`) an old one can come
 * up only because a newer one left, so there one counts when it came to be after `since`.
 */
export function newIn(
	items: readonly Item[],
	known: readonly Known[],
	{ since, full }: { readonly since: number; readonly full: boolean },
): { readonly fresh: Item[]; readonly known: Known[] } {
	const before = new Set(known.map(({ key }) => key));
	const here = new Set(items.map(({ key }) => key));
	const fresh = items.filter(({ key, at }) => !before.has(key) && !(full && at < since));

	const missing = known
		.filter(({ key }) => !here.has(key))
		.map(({ key, gone }) => ({ key, gone: gone + 1 }))
		.filter(({ gone }) => gone < LOOKS || full);

	return { fresh, known: [...[...here].map((key) => ({ key, gone: 0 })), ...missing].slice(0, KNOWN_MAX) };
}

/** What was new lately, the newest first. */
export const Happened = arr(obj({ at: int(), key: str(), title: str(), text: str() }));

/** The routine asks for what happened since it asked last: this much more, as the two run beside each other. */
const OVERLAP_MS = 2000;
const STARTS_MAX = 20;

/** What of `happened` starts the routine that looks at `now`, and looked at `since` before. */
export const startsSince = (
	happened: readonly (Start & { readonly at: number })[],
	{ since, now }: { readonly since: number; readonly now: number },
): { starts: Start[]; again: number } => ({
	starts: happened
		.filter(({ at }) => at > since - OVERLAP_MS && at <= now)
		.slice(0, STARTS_MAX)
		.map(({ key, title, text }) => ({ key, title, text })),
	again: 0,
});

/** The lines of `printed`, each once. */
export const linesOf = (printed: string): Item[] =>
	[...new Set(printed.split("\n").map((line) => line.trim()))]
		.filter((line) => line !== "")
		.map((line) => ({ key: line, title: line.slice(0, 200), text: line, at: 0 }));
