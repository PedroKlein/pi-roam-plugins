// The person's focus on this page: its goal and time, the sessions it leaves out, and what those ask.
import {
	type Context,
	PI_WORKSPACE,
	RequestInbox,
	type RequestView,
	type SelectionRow,
	type SessionId,
	sessionOf,
} from "@earendil-works/pi-roam/v1";
import type { SessionSummary } from "@earendil-works/pi-roam/v1/sessions";
import { ReadAt } from "@earendil-works/pi-roam/v1/sessions";
import { type Held, useAction, useHeld, useMe, useSelection } from "@earendil-works/pi-roam/v1/web";
import { usePreference } from "@earendil-works/pi-roam/v1/web/preferences";
import { markOf } from "@earendil-works/pi-roam/v1/web/sessions";
import { useEffect, useEffectEvent, useMemo, useState, useSyncExternalStore } from "react";
import {
	type Focus,
	Focusing,
	type Kept,
	Pacing,
	type Parked,
	Parking,
	Pausing,
	type Pomodoro,
	Sessions,
} from "../contract.ts";
import { useDesk } from "./desk-here.ts";

const PARKED = ["parked"] as const;
const REVISION = ["revision"] as const;
const EVERYWHERE = { screen: Sessions.name, workspace: PI_WORKSPACE } as const;

const MINUTE_MS = 60_000;
const TICK_MS = 1000;
const RECENT_MS = 24 * 60 * MINUTE_MS;
/** A session nobody has read may be one an agent or a routine made: only a newer one counts as the person's. */
const UNREAD_RECENT_MS = 2 * 60 * MINUTE_MS;
const ASKED_MAX = 50;
const PARK_MAX = 12;
/** As many as one call parks. */
export const PARKED_MAX = 20;

export interface FocusHere {
	readonly focus: Focus;
	readonly goal: Kept;
	readonly pomodoro: Pomodoro | undefined;
	/** The time of the focus, or of its round or break. */
	readonly clock: Clock;
}

interface Clock {
	readonly since: number;
	/** `null` without an end. */
	readonly until: number | null;
	/** When the person stopped it, if it stands still. */
	readonly pausedAt: number | undefined;
}

export type SetFocus = (focus: Focus | null, context: Context) => Promise<void>;

/** The focus, `undefined` without one, and how to change it. */
export function useFocus(): readonly [FocusHere | undefined, SetFocus] {
	const [focus, set] = usePreference(Focusing);
	const [pacing] = usePreference(Pacing);
	const desk = useDesk();
	const pomodoro = pacing !== null && pacing.focusedAt === focus?.since ? pacing : undefined;
	const [pausing] = usePreference(Pausing);
	const goal = focus === null ? undefined : desk?.all.find(({ id }) => id === focus.todo);

	if (focus === null || goal?.doneAt !== null) {
		return [undefined, set];
	}

	const { since, until } = pomodoro ?? focus;
	const pause = pausing?.since === since ? pausing : undefined;
	// A paused focus has no end meanwhile, so that Away and Pets don't take it for one that is over.
	const clock = { since, until: until ?? pause?.until ?? null, pausedAt: pause?.at };

	return [{ focus, goal, pomodoro, clock }, set];
}

/** Forgets a focus whose goal was finished or removed on the Desk. */
export function useForgetReached(): void {
	const [focus, set] = usePreference(Focusing);
	const goals = useDesk()?.all;
	const forgetting = useAction();

	const forget = useEffectEvent(() => {
		void forgetting.run(async (context) => set(null, context));
	});

	useEffect(() => {
		if (focus === null || goals === undefined) {
			return;
		}

		const goal = goals.find(({ id }) => id === focus.todo);
		// The todo of a focus that just began may not be here yet.
		const isReached = goal === undefined ? Date.now() - focus.since > MINUTE_MS : goal.doneAt !== null;

		if (isReached) {
			forget();
		}
	}, [focus, goals]);
}

/** Minutes until the focus, round or break is over and the part of its time that is gone; `undefined` without an end. */
export function useTimeLeft(
	here: FocusHere | undefined,
): { readonly minutes: number; readonly gone: number } | undefined {
	const { since = 0, until = null, pausedAt } = here?.clock ?? {};
	const ticked = useSyncExternalStore(until === null || pausedAt !== undefined ? never : everyTick, tick, tick);

	if (until === null) {
		return undefined;
	}

	const now = pausedAt ?? ticked;

	return {
		minutes: Math.max(0, Math.ceil((until - Math.max(now, since)) / MINUTE_MS)),
		gone: Math.min(1, Math.max(0, (now - since) / (until - since))),
	};
}

function everyTick(changed: () => void): () => void {
	const timer = setInterval(changed, TICK_MS);

	return () => {
		clearInterval(timer);
	};
}

function never(): () => void {
	return () => undefined;
}

function tick(): number {
	return Math.floor(Date.now() / TICK_MS) * TICK_MS;
}

/** The sessions, the last touched first; `undefined` until known. */
export function useSessions(): readonly SelectionRow[] | undefined {
	const list = useSelection(Sessions, EVERYWHERE);

	return list.kind === "ready" ? list.rows : undefined;
}

/** Has `useSessions` go back as far as `wanted`: Pi gives the last 50 at first. */
export function useSessionsBackTo(wanted: readonly SessionId[]): void {
	const list = useSelection(Sessions, EVERYWHERE);
	// eslint-disable-next-line @typescript-eslint/unbound-method -- it stays the same function; only its type is a method
	const { run } = useAction();

	const isShort =
		list.kind === "ready" && list.moreAfter && wanted.some((id) => !list.rows.some((row) => idOfRow(row) === id));

	useEffect(() => {
		if (isShort) {
			void run(list.more);
		}
	}, [isShort, list, run]);
}

/** The sessions that would pull the person away from `focused`: those that ask, and those busy, unread or used lately. */
export function toPark(
	rows: readonly SelectionRow[],
	focused: readonly SessionId[],
	asked: readonly RequestView[],
): readonly SelectionRow[] {
	const isActive = (row: SelectionRow) => {
		const age = Date.now() - row.touchedAt;

		return (
			rankOf(row, asked) === 0 ||
			(row.marks[ReadAt.name] === undefined ? age < UNREAD_RECENT_MS : markOf(row) !== "idle" || age < RECENT_MS)
		);
	};

	return rows
		.filter((row) => !focused.includes(idOfRow(row)) && !hasNothing(row) && isActive(row))
		.sort((a, b) => rankOf(a, asked) - rankOf(b, asked))
		.slice(0, PARK_MAX);
}

const RANK = { "needs-you": 0, failed: 1, none: 2, working: 3 } as const;

/** The order in which sessions need the person: those that ask, that failed, that ended, that work. */
export function rankOf(row: SelectionRow | undefined, asked: readonly RequestView[]): number {
	return asked.some(({ workspace }) => workspace === row?.row) ? 0 : RANK[row?.attention ?? "none"];
}

/** The sessions `toPark` leaves alone though something was said there. */
export function leftOut(
	rows: readonly SelectionRow[],
	focused: readonly SessionId[],
	parked: readonly SelectionRow[],
): readonly SelectionRow[] {
	return rows.filter((row) => !focused.includes(idOfRow(row)) && !hasNothing(row) && !parked.includes(row));
}

/** The session a row of `useSessions` is about. */
export function idOfRow({ row }: SelectionRow): SessionId {
	return sessionOf(row as Parameters<typeof sessionOf>[0]);
}

/** Whether nothing was ever answered or asked in the session of `row`, and nothing is on its way. */
export function hasNothing(row: SelectionRow): boolean {
	return row.attention === "none" && momentOf(row, []) === 0;
}

/** When the session of `row` last answered or asked something. */
export function momentOf(row: SelectionRow, asked: readonly RequestView[]): number {
	const summary = row.summary as SessionSummary | null;
	const raised = asked.filter(({ workspace }) => workspace === row.row).map(({ raisedAt }) => raisedAt);

	return Math.max(summary?.answeredAt ?? 0, ...raised);
}

export interface ParkingHere {
	readonly parked: readonly Parked[];
	readonly send: Held<typeof Parking, typeof PARKED>["plain"];
}

/** The parked sessions; `undefined` until known. */
export function useParking(): ParkingHere | undefined {
	const hold = useHeld(Parking, {}, PARKED);

	return hold.kind === "ready" ? { parked: hold.held.data.parked, send: hold.held.plain } : undefined;
}

/** What waits for the person's answer in any session, the oldest first. */
export function useAsked(): readonly RequestView[] {
	const me = useMe();
	const inbox = useHeld(RequestInbox, me?.kind === "person" ? {} : undefined, REVISION);
	const held = inbox.kind === "ready" ? inbox.held : undefined;
	const revision = held?.data.revision;
	const [rows, setRows] = useState<readonly RequestView[]>([]);
	// eslint-disable-next-line @typescript-eslint/unbound-method -- it stays the same function; only its type is a method
	const { overlap } = useAction(held);

	useEffect(() => {
		if (held === undefined || revision === undefined) {
			return;
		}

		void overlap(async (ctx) => held.plain.actionablePage({ limit: ASKED_MAX }, ctx)).then((read) => {
			if (read.kind === "done") {
				setRows(read.value.rows);
			}
		});
	}, [held, revision, overlap]);

	return useMemo(() => rows.toSorted((a, b) => a.raisedAt - b.raisedAt), [rows]);
}
