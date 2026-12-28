// The page's texts made of several, and times as a person says them.
import type { Messages, Translator } from "@earendil-works/pi-roam/v1";
import { useMessages } from "@earendil-works/pi-roam/v1/web";
import type { Last } from "../contract.ts";
import { messages } from "../messages.ts";

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;

export type Words = typeof messages extends Messages<infer N, infer M> ? Translator<N, M> : never;

export function useWords(): Words {
	return useMessages(messages).t;
}

export const dollars = (amount: number): string =>
	Number.isInteger(amount) ? `$${String(amount)}` : `$${amount.toFixed(2)}`;

/** When `at` comes, from `now`: soon in minutes, else its day and time. */
export function comes(at: number, now: number, t: Words): string {
	const minutes = Math.ceil((at - now) / MINUTE);

	if (minutes < 60) {
		return t("inMinutes", minutes);
	}

	const time = timeOf(at);
	const days = Math.round((startOfDay(at) - startOfDay(now)) / DAY);

	if (days === 0) {
		return time;
	}

	return days === 1 ? `${t("tomorrow")} ${time}` : `${dayOf(at)} ${time}`;
}

/** The day of `at`, as "Mon 28 Dec". */
export const dayOf = (at: number): string =>
	new Date(at).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" }).replace(",", "");

export const timeOf = (at: number): string =>
	new Date(at).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });

const startOfDay = (at: number): number => new Date(at).setHours(0, 0, 0, 0);

/** What a check said last. */
export function checkedWords({ at, said, note }: Last, t: Words): string {
	const time = `${timeOf(at)}, ${dayOf(at)}`;

	if (said === "failed") {
		return t("checkedFailed", time, note);
	}

	return said === "go" ? t("checkedGo", time) : t("checkedNothing", time);
}

const STATES = {
	none: "stateNone",
	waiting: "stateWaiting",
	starting: "stateStarting",
	running: "stateRunning",
	asks: "stateAsks",
	done: "stateDone",
	nothing: "stateNothing",
	failed: "stateFailed",
	stopped: "stateStopped",
	paused: "statePaused",
	back: "markBack",
} as const;

export type State = keyof typeof STATES;

export const stateWords = (state: State, t: Words): string => t(STATES[state]);

/** What a run came to, or how it stands. */
export function runWords({ state, note }: { readonly state: State; readonly note: string }, t: Words): string {
	const words = stateWords(state, t);

	if (note === "") {
		return words;
	}

	return state === "failed" ? `${words}: ${note}` : note;
}
