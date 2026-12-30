// The notes about sessions, written by the model of each: few at a time, and once for every answer or question.
import {
	BACKGROUND_CONTEXT,
	type EpochMs,
	epochOf,
	type SelectionRow,
	type SessionId,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import { useAction, useHost } from "@earendil-works/pi-roam/v1/web";
import { useEffect, useRef, useSyncExternalStore } from "react";
import { Helper, type Parked, type Standing } from "../contract.ts";
import { idOfRow, momentOf, useAsked, useParking, useSessions } from "./focus-here.ts";

const AT_ONCE = 3;

/** What is known of a session at one moment; `standing` is `null` where no model could tell. */
export interface Noted {
	readonly upTo: EpochMs;
	readonly standing: Standing | null;
}

type Host = ReturnType<typeof useHost>;

let noted: ReadonlyMap<SessionId, Noted> = new Map();
const asked = new Map<SessionId, number>();
const waiting: (() => Promise<void>)[] = [];
const listeners = new Set<() => void>();
let running = 0;

/** What this page has had written about sessions. */
export function useNoted(): ReadonlyMap<SessionId, Noted> {
	return useSyncExternalStore(subscribe, read, read);
}

/** Has a note written about each of `rows`, unless one tells of its last answer or question already. */
export function useWriteNotes(rows: readonly SelectionRow[]): void {
	const host = useHost();
	const requests = useAsked();
	const wanted = rows.map((row) => ({ session: idOfRow(row), upTo: momentOf(row, requests) }));

	useEffect(() => {
		for (const { session, upTo } of wanted) {
			if ((asked.get(session) ?? -1) < upTo) {
				asked.set(session, upTo);
				waiting.push(async () => write(host, session, upTo));
			}
		}

		next();
	});
}

/** Keeps the notes of parked sessions: those that have none, and with `fresh` also those that are behind. */
export function KeepNotes({ fresh = false }: { readonly fresh?: boolean }): null {
	const parking = useParking();
	const rows = useSessions();
	const requests = useAsked();
	const known = useNoted();
	const keeping = useAction();
	const told = useRef(new Map<SessionId, EpochMs>());
	const { parked = [], send } = parking ?? {};

	const isBehind = ({ session, standing, upTo }: Parked, row: SelectionRow) =>
		idOfRow(row) === session && (standing === null || (fresh && upTo < momentOf(row, requests)));

	const isSeen = useSyncExternalStore(onVisibility, isVisible, isVisible);

	// Every open tab has this, and each would have the same notes written.
	useWriteNotes(isSeen ? (rows ?? []).filter((row) => parked.some((each) => isBehind(each, row))) : []);

	useEffect(() => {
		for (const { session, standing, upTo } of parked) {
			const found = known.get(session);

			if (
				send !== undefined &&
				found?.standing &&
				(standing === null || found.upTo > upTo) &&
				told.current.get(session) !== found.upTo
			) {
				const note = { session, standing: found.standing, upTo: found.upTo };
				told.current.set(session, found.upTo);
				void keeping.overlap(async (context) => send.tell(note, context));
			}
		}
	}, [known, parked, send, keeping]);

	return null;
}

function isVisible(): boolean {
	return document.visibilityState === "visible";
}

function onVisibility(changed: () => void): () => void {
	document.addEventListener("visibilitychange", changed);

	return () => {
		document.removeEventListener("visibilitychange", changed);
	};
}

function next(): void {
	while (running < AT_ONCE) {
		const job = waiting.shift();

		if (job === undefined) {
			return;
		}

		running += 1;

		void job().finally(() => {
			running -= 1;
			next();
		});
	}
}

async function write(host: Host, session: SessionId, upTo: number): Promise<void> {
	const standing = await host
		.root(async (ctx) => {
			const helper = withTicks(await ctx.get(Helper, { session }), "send");

			return (await helper?.stand({}, ctx)) ?? null;
		}, BACKGROUND_CONTEXT)
		.catch(() => null);

	noted = new Map(noted).set(session, { upTo: epochOf(upTo), standing });

	for (const listener of listeners) {
		listener();
	}
}

function read(): ReadonlyMap<SessionId, Noted> {
	return noted;
}

function subscribe(changed: () => void): () => void {
	listeners.add(changed);

	return () => {
		listeners.delete(changed);
	};
}
