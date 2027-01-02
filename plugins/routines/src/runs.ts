// A routine's runs as data: what a trigger's starts add, what is next, how one ends.
import { type SessionId, type ThingId, uuidv7 } from "@earendil-works/pi-roam/v1";
import type { Followed, Run, Setup, Start, Values } from "../contract.ts";

const KEPT = 50;
const WAITING_MAX = 20;
const MINUTE = 60_000;

/** How long a run may wait for a person's answer, and for a yes. */
const ANSWER_MS = 8 * 60 * MINUTE;
const APPROVAL_MS = 7 * 24 * 60 * MINUTE;

export const isOpen = ({ state }: Run): boolean => state === "starting" || state === "running" || state === "asks";

export const isEnded = (run: Run): boolean => run.state !== "waiting" && !isOpen(run);

/** Whether whoever `when` means hears of `run`. */
export function isNews({ state, note, report }: Run, when: Setup["tells"]["when"]): boolean {
	if (state === "failed") {
		return true;
	}

	const said = note !== "" || report !== "";

	return when === "always" ? state !== "stopped" : when === "news" && state === "done" && said;
}

function newRun(trigger: ThingId | null, start: Start, values: Values = [], asker: SessionId | null = null): Run {
	return {
		run: uuidv7(),
		trigger,
		key: start.key,
		why: start.title,
		text: start.text,
		state: "waiting",
		session: null,
		startedAt: Date.now(),
		endedAt: 0,
		workedMs: 0,
		askedMs: 0,
		note: "",
		said: null,
		cost: 0,
		values,
		asker,
		report: "",
		told: false,
		followedAt: 0,
		copy: null,
		branch: "",
	};
}

/** `runs` with one that `why` asks for, with `values`; `asker` is the session whose agent did. */
export const withAsked = (
	runs: readonly Run[],
	why: string,
	values: Values = [],
	asker: SessionId | null = null,
): Run[] => trimmed([newRun(null, { key: "", title: why, text: "" }, values, asker), ...runs]);

/**
 * `runs` with what `trigger` started, newest first. A start seen before adds none, and one that says nothing of its own
 * (a schedule's) none while another of its trigger still waits.
 */
export function withStarts(runs: readonly Run[], trigger: ThingId, starts: readonly Start[]): Run[] {
	let all = [...runs];

	for (const start of starts) {
		const mine = all.filter((run) => run.trigger === trigger);
		const seen = mine.some((run) => run.key === start.key);
		const crowded = start.text === "" && mine.some((run) => run.state === "waiting");

		if (!seen && !crowded && all.filter((run) => run.state === "waiting").length < WAITING_MAX) {
			all = [newRun(trigger, start), ...all];
		}
	}

	return trimmed(all);
}

function trimmed(runs: readonly Run[]): Run[] {
	const kept = new Set(runs.filter(isEnded).slice(0, KEPT));

	return runs.filter((run) => !isEnded(run) || kept.has(run));
}

/** The runs from `time` on, and whether they are all of them or only those still kept. */
export function runsSince(runs: readonly Run[], time: number): { runs: Run[]; whole: boolean } {
	const recent = runs.filter(({ startedAt }) => startedAt >= time);

	return { runs: recent, whole: recent.filter(isEnded).length < KEPT };
}

export const changed = (runs: readonly Run[], id: string, change: (run: Run) => Run): Run[] =>
	runs.map((run) => (run.run === id ? change(run) : run));

export const startedIn = (run: Run, session: SessionId | null): Run => ({
	...run,
	state: "running",
	session,
	text: "",
	startedAt: Date.now(),
	followedAt: Date.now(),
});

/** How a run's work can end. */
export type Ending = "done" | "failed" | "nothing" | "stopped";

/** `run` at its end. */
export function ended(run: Run, state: Ending, note: string, { cost = run.cost, report = "" } = {}): Run {
	const { step: _step, approval: _approval, ...rest } = run;

	return { ...rest, state, note, text: "", endedAt: Date.now(), cost, report };
}

/** `run` as its work goes on, `ms` after the last look. */
export const goingOn = (run: Run, followed: Followed, now: number, ms: number): Run => ({
	...movedTo(run, followed),
	state: followed.state === "asks" ? "asks" : "running",
	workedMs: run.workedMs + (run.state === "asks" ? 0 : ms),
	askedMs: run.askedMs + (run.state === "asks" ? ms : 0),
	followedAt: now,
	cost: followed.cost,
});

/** `run` where its work is now. What was said in another session isn't its end. */
function movedTo(run: Run, { session = run.session, level, step, approval = false }: Followed): Run {
	const at = { ...run, approval, ...(step === undefined ? {} : { step }) };

	if (session === run.session) {
		return at;
	}

	const { sessions = [] } = run;

	return {
		...at,
		session,
		sessions: session === null ? sessions : [...sessions, { session, ...(level === undefined ? {} : { level }) }],
		said: null,
		note: "",
		report: "",
	};
}

/** Every session that `run` worked in. */
export const sessionsOf = ({ session, sessions = [] }: Run): SessionId[] => [
	...new Set([...(session === null ? [] : [session]), ...sessions.map((each) => each.session)]),
];

/** Why `run` has to stop, in words, or nothing. */
export function overLimit(run: Run, { minutes, dollars }: Pick<Setup, "minutes" | "dollars">): string | undefined {
	if (run.cost > dollars) {
		return `Stopped at its limit of $${String(dollars)}`;
	}

	if (run.state === "asks") {
		if (run.approval === true) {
			return run.askedMs > APPROVAL_MS ? "Nobody said to go on in 7 days" : undefined;
		}

		return run.askedMs > ANSWER_MS ? "Nobody answered its question in 8 hours" : undefined;
	}

	return run.workedMs > minutes * MINUTE ? `Stopped at its limit of ${String(minutes)} minutes` : undefined;
}

/** Those that begin now, when `atOnce` may go on at the same time: first what a restart cut off, then the oldest. */
export function nextRuns(runs: readonly Run[], atOnce: number): Run[] {
	const busy = runs.filter(({ state }) => state === "running" || state === "asks").length;

	const [starting, waiting] = [
		runs.filter(({ state }) => state === "starting"),
		runs.filter(({ state }) => state === "waiting"),
	];

	return [...starting, ...waiting.reverse()].slice(0, Math.max(0, atOnce - busy));
}

/** How many of the newest ended runs failed in a row. */
export function failuresInARow(runs: readonly Run[]): number {
	const judged = runs.filter((run) => isEnded(run) && run.state !== "stopped");
	const worked = judged.findIndex((run) => run.state !== "failed");

	return worked === -1 ? judged.length : worked;
}
