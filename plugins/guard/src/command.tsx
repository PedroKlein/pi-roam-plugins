// A command as a person reads it: whole, with what a rule found standing out.
import type { ReactNode } from "react";
import styles from "./guard.module.css";
import type { Range } from "./rules.ts";

interface Part {
	readonly text: string;
	readonly at: number;
	readonly found: boolean;
}

/** `text` cut where the found stretches start and end. */
function partsOf(text: string, ranges: readonly Range[]): Part[] {
	const cuts = [0, text.length, ...ranges.flatMap(({ start, end }) => [start, end])];
	const edges = [...new Set(cuts)].filter((cut) => cut >= 0 && cut <= text.length).sort((a, b) => a - b);

	return edges.slice(0, -1).map((at, index) => ({
		text: text.slice(at, edges[index + 1]),
		at,
		found: ranges.some(({ start, end }) => start <= at && at < end),
	}));
}

export function Command({ text, ranges }: { readonly text: string; readonly ranges: readonly Range[] }): ReactNode {
	return (
		// biome-ignore lint/a11y/noNoninteractiveTabindex: a long command scrolls, also for the keyboard.
		<pre className={styles["command"]} data-guard-command="" tabIndex={0}>
			{partsOf(text, ranges).map((part) =>
				part.found ? <mark key={part.at}>{part.text}</mark> : <span key={part.at}>{part.text}</span>,
			)}
		</pre>
	);
}
