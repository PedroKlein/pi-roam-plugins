// Which sessions' runs ended, told from what the sessions' list says before and after.
import type { EpochMs, SelectionRow, WorkspaceId } from "@earendil-works/pi-roam/v1";
import { ReadAt, type SessionSummary } from "@earendil-works/pi-roam/v1/sessions";
import { Muted } from "../contract.ts";

/** A run that ended: `ms` is how long it took, as far as this Pi saw it. */
export interface Ended {
	readonly session: WorkspaceId;
	readonly parent: WorkspaceId;
	readonly name: string;
	readonly failed: string | undefined;
	readonly ms: number;
	readonly answeredAt: EpochMs;
}

export class Runs {
	readonly #startedAt = new Map<string, number>();
	readonly #answeredAt = new Map<string, EpochMs>();

	/** Takes the list as it is now and answers the runs that ended since the last one. */
	ended(rows: readonly SelectionRow[], now: number): readonly Ended[] {
		const ended: Ended[] = [];

		for (const row of rows) {
			const summary = summaryOf(row);

			if (summary === null) {
				continue;
			}

			if (summary.busy > 0) {
				if (!this.#startedAt.has(row.row)) {
					this.#startedAt.set(row.row, now);
				}

				this.#answeredAt.set(row.row, this.#answeredAt.get(row.row) ?? summary.answeredAt);
				continue;
			}

			const started = this.#startedAt.get(row.row);
			const answered = this.#answeredAt.get(row.row);
			this.#startedAt.delete(row.row);
			this.#answeredAt.set(row.row, summary.answeredAt);

			if (started === undefined || answered === undefined) {
				continue;
			}

			const failed = summary.run === "failed" ? (summary.reason ?? "") : undefined;

			// A stopped run ends with neither a new answer nor a failure.
			if (failed !== undefined || summary.answeredAt > answered) {
				ended.push({
					session: row.row as WorkspaceId,
					parent: row.parent,
					name: row.name,
					failed,
					ms: now - started,
					answeredAt: summary.answeredAt,
				});
			}
		}

		return ended;
	}
}

export function workingIn(rows: readonly SelectionRow[]): readonly WorkspaceId[] {
	return rows.filter((row) => (summaryOf(row)?.busy ?? 0) > 0).map(({ row }) => row as WorkspaceId);
}

export function isMuted(row: SelectionRow | undefined): boolean {
	return row?.marks[Muted.name] === true;
}

/** Whether the person has seen the answer written at `answeredAt`. */
export function hasRead(row: SelectionRow | undefined, answeredAt: EpochMs): boolean {
	const read = row?.marks[ReadAt.name];

	return typeof read === "number" && read >= answeredAt;
}

function summaryOf(row: SelectionRow): SessionSummary | null {
	return row.summary as SessionSummary | null;
}
