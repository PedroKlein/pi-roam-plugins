// A place's coordinators, and the sessions beside one, by what they need.
import { type IdOf, type RequestView, type SessionId, sessionOf, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import { type Held, useSelection, useThing, useThings, useWorkspace } from "@earendil-works/pi-roam/v1/web";
import { markOf, type RowStatus, type SessionStatus } from "@earendil-works/pi-roam/v1/web/sessions";
import { useMemo } from "react";
import { Desk, Desks, type Thread } from "../contract.ts";
import { useWaiting } from "./waiting.ts";

/** The groups in the order they show: `attention` asks this person something, failed or was stopped; `others` don't
 * report. */
export const GROUPS = ["attention", "waitingOther", "working", "done", "others"] as const;

export type Group = (typeof GROUPS)[number];

/** A session beside the coordinator, as the person may see it. */
export interface ThreadRow {
	readonly session: SessionId;
	readonly name: string;
	readonly hidden: boolean;
	readonly touchedAt: number;
	readonly status: RowStatus;
	readonly mark: SessionStatus;
	/** `undefined` for one that doesn't report. */
	readonly thread: Thread | undefined;
	readonly requests: readonly RequestView[];
}

export type Threads = ReadonlyMap<Group, readonly ThreadRow[]>;

const CHILDREN = ["children"] as const;
const THREADS = ["threads"] as const;
const DESK = { kind: Desk } as const;

export type DeskHeld = Held<typeof Desk.contract, typeof THREADS>;

/** What makes `session` a coordinator; `undefined` for another session, or until it is there. */
export function useDesk(session: SessionId): DeskHeld | undefined {
	const workspace = session as string as WorkspaceId;
	const list = useThings(workspace, DESK);
	const row = list.kind === "ready" ? list.rows[0] : undefined;
	const hold = useThing(Desk, workspace, row?.thing as IdOf<typeof Desk> | undefined, THREADS);

	return hold.kind === "ready" ? hold.held : undefined;
}

/** The coordinators right in `place`, the oldest first; `undefined` until known. */
export function useCoordinators(place: WorkspaceId): readonly SessionId[] | undefined {
	const desks = useSelection(Desks, { workspace: place });
	const here = useWorkspace(place, CHILDREN);

	return useMemo(() => {
		if (desks.kind !== "ready" || here.kind !== "ready") {
			return undefined;
		}

		const children = new Set(here.held.data.children.rows.map(({ workspace }) => workspace));

		return desks.rows.flatMap(({ parent }) => (children.has(parent) ? [sessionOf(parent)] : []));
	}, [desks, here]);
}

/** The sessions of `place` beside its coordinators, by group, each the last active first. */
export function useThreads(place: WorkspaceId, threads: readonly Thread[]): Threads | undefined {
	const here = useWorkspace(place, CHILDREN);
	const coordinators = useCoordinators(place);
	const waiting = useWaiting();

	return useMemo(() => {
		if (here.kind !== "ready" || coordinators === undefined) {
			return undefined;
		}

		const rows = here.held.data.children.rows.flatMap(({ workspace, kind, name, presence }): ThreadRow[] => {
			const session = sessionOf(workspace);

			if (kind !== SessionWorkspace.name || presence.kind !== "present" || coordinators.includes(session)) {
				return [];
			}

			return [
				{
					session,
					name,
					hidden: presence.access.private,
					touchedAt: presence.touchedAt,
					status: presence,
					mark: markOf(presence),
					thread: threads.find((each) => each.session === session),
					requests: waiting.get(session) ?? [],
				},
			];
		});

		return Map.groupBy(
			rows.toSorted((a, b) => b.touchedAt - a.touchedAt),
			groupOf,
		);
	}, [here, coordinators, threads, waiting]);
}

function groupOf({ thread, requests, mark, status }: ThreadRow): Group {
	if (thread === undefined) {
		return "others";
	}

	if (requests.length > 0) {
		return "attention";
	}

	if (mark === "working") {
		return "working";
	}

	if (endOf(status) !== undefined) {
		return "attention";
	}

	return thread.asking ? "waitingOther" : "done";
}

/** How the last run ended, where that wasn't with an answer. */
export function endOf({ summary }: RowStatus): "failed" | "stopped" | undefined {
	const run = summary?.["run"];

	return run === "failed" || run === "stopped" ? run : undefined;
}
