// The hours in which a pet sleeps, by the clock of whoever looks at it.
import type { Quiet } from "../contract.ts";

const MINUTE_MS = 60_000;
/** A weekend with a night on both sides. */
const LONGEST_MIN = 4 * 24 * 60;

export function isQuietAt({ from, to, weekends }: Quiet, at: number): boolean {
	const date = new Date(at);

	if (weekends && (date.getDay() === 0 || date.getDay() === 6)) {
		return true;
	}

	if (from === undefined || to === undefined) {
		return false;
	}

	const minute = date.getHours() * 60 + date.getMinutes();

	return from <= to ? minute >= from && minute < to : minute >= from || minute < to;
}

/** When the quiet hours end that it is in at `at`. */
export function quietEnds(quiet: Quiet, at: number): number {
	const start = Math.floor(at / MINUTE_MS) * MINUTE_MS;
	let minutes = 0;

	while (minutes < LONGEST_MIN && isQuietAt(quiet, start + minutes * MINUTE_MS)) {
		minutes += 1;
	}

	return start + minutes * MINUTE_MS;
}
