// What is new in a list that is read again and again.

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
export interface Known {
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

/** The lines of `printed`, each once. */
export const linesOf = (printed: string): Item[] =>
	[...new Set(printed.split("\n").map((line) => line.trim()))]
		.filter((line) => line !== "")
		.map((line) => ({ key: line, title: line.slice(0, 200), text: line, at: 0 }));
