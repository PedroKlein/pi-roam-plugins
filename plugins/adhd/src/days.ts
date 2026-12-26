// Days where the person is, as `2026-01-31`.
import { useSyncExternalStore } from "react";

const DAY_MS = 24 * 3_600_000;
const MINUTE_MS = 60_000;

/** The day it is now. */
export function today(): string {
	const now = new Date();

	return new Date(now.getTime() - now.getTimezoneOffset() * MINUTE_MS).toISOString().slice(0, 10);
}

/** The day it is now, also after midnight. */
export function useToday(): string {
	return useSyncExternalStore(everyMinute, today, today);
}

/** The day `count` days after `day`. */
export function daysAfter(day: string, count: number): string {
	return new Date(Date.parse(day) + count * DAY_MS).toISOString().slice(0, 10);
}

/** The first Monday after `day`. */
export function mondayAfter(day: string): string {
	return daysAfter(day, (8 - new Date(Date.parse(day)).getUTCDay()) % 7 || 7);
}

/** `day` as a person says it on `now`: its weekday in the week ahead, else its date. */
export function dayName(day: string, now: string, locale: string | undefined): string {
	const isNear = day <= daysAfter(now, 6);

	return new Date(Date.parse(day)).toLocaleDateString(locale, {
		timeZone: "UTC",
		...(isNear ? { weekday: "long" } : { day: "numeric", month: "long" }),
	});
}

function everyMinute(changed: () => void): () => void {
	const timer = setInterval(changed, MINUTE_MS);

	return () => {
		clearInterval(timer);
	};
}
