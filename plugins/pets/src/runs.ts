// Which sessions' runs ended, told from what the sessions' list says before and after.
import type { SelectionRow, WorkspaceId } from "@earendil-works/pi-roam/v1";
import type { SessionSummary } from "@earendil-works/pi-roam/v1/sessions";

const LONG_MS = 60_000;

/** A run that ended. */
export interface Ended {
	readonly session: WorkspaceId;
	readonly name: string;
	readonly place: WorkspaceId;
	readonly minutes: number;
	/** Why it failed; none when it finished. */
	readonly failed: string | undefined;
	/** The person's pet said that it would tell. */
	readonly isPromised: boolean;
}

interface Seen {
	/** Since when it works; none when it doesn't. */
	readonly since: number | undefined;
	readonly answeredAt: number;
	readonly hasFailed: boolean;
}

const NEW: Seen = { since: undefined, answeredAt: 0, hasFailed: false };

/** Follows the list: `ended` answers the runs that ended since it was last called, short ones only when they failed. */
export class Runs {
	readonly #seen = new Map<string, Seen>();
	readonly #promised = new Set<string>();
	#hasLooked = false;

	/** Tells of the next end of a run in `session`, however short. */
	promise(session: WorkspaceId): void {
		this.#promised.add(session);
	}

	ended(rows: readonly SelectionRow[], now: number): readonly Ended[] {
		const isNews = this.#hasLooked;
		this.#hasLooked ||= rows.length > 0;

		return rows.flatMap(({ row, name, parent, summary: said }) => {
			const summary = said as SessionSummary | null;

			if (summary === null) {
				return [];
			}

			const known = this.#seen.get(row);
			// A run may fail before its new session was ever seen without one.
			const before = known ?? (isNews ? NEW : undefined);
			const isBusy = summary.busy > 0;
			const hasFailed = summary.run === "failed" && !isBusy;
			const since = isBusy ? (before?.since ?? now) : undefined;
			const answeredAt = isBusy && before?.since !== undefined ? before.answeredAt : summary.answeredAt;
			this.#seen.set(row, { since, answeredAt, hasFailed });

			if (before === undefined || isBusy) {
				return [];
			}

			const ms = now - (before.since ?? now);
			// A stopped run ends with neither a new answer nor a failure.
			const isPromised = this.#promised.has(row);
			const hasFinished = (ms >= LONG_MS || isPromised) && summary.answeredAt > before.answeredAt;
			const failed = hasFailed && !before.hasFailed ? (summary.reason ?? "") : undefined;

			if (!hasFinished && failed === undefined) {
				return [];
			}

			this.#promised.delete(row);
			const minutes = Math.round(ms / LONG_MS);

			return [{ session: row as WorkspaceId, name, place: parent, minutes, failed, isPromised }];
		});
	}
}

export function isWorking(row: SelectionRow): boolean {
	return ((row.summary as SessionSummary | null)?.busy ?? 0) > 0;
}

/** How the agent of a session is doing, in words for a model. */
export function sessionStateOf({ summary }: SelectionRow, now: number): string {
	const { busy = 0, answeredAt = 0, run } = (summary ?? {}) as Partial<SessionSummary>;

	if (busy > 0) {
		return "Its agent works right now.";
	}

	if (run === "failed") {
		return "Its agent's last run failed.";
	}

	return answeredAt === 0
		? "Its agent was asked nothing yet."
		: `Its agent finished its answer ${String(Math.round((now - answeredAt) / LONG_MS))} minutes ago and does nothing now.`;
}
