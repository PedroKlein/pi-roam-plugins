// The notes about sessions, written by the model of each: few at a time, and once for every answer or question.
import { type EpochMs, epochOf, type RequestView, type SelectionRow, type SessionId } from "@earendil-works/pi-roam/v1";
import { plugin, slotOf, useAction, useHost, usePageSlot } from "@earendil-works/pi-roam/v1/web";
import { useEffect, useRef, useSyncExternalStore } from "react";
import type { Parked, Standing } from "../contract.ts";
import { adhdPlugin } from "../plugin.ts";
import { askHelper } from "./ask-helper.ts";
import { idOfRow, momentOf, useAsked, useParking, useSessions, useSessionsBackTo } from "./focus-here.ts";

const AT_ONCE = 3;

/** What is known of a session at one moment; `standing` is `null` where no model could tell. */
export type Noted = Readonly<{
	upTo: EpochMs;
	standing: Standing | null;
	/** Whether the session answered at all. */
	isReached: boolean;
}>;

type Host = ReturnType<typeof useHost>;

const AllNoted = plugin(adhdPlugin.name).pageSlot<Readonly<Record<SessionId, Noted | undefined>>>("noted", {
	initial: {},
});

const asked = new Map<SessionId, number>();
const waiting: (() => Promise<void>)[] = [];
let running = 0;

/** What this page has had written about sessions. */
export function useNoted(): Readonly<Record<SessionId, Noted | undefined>> {
	return usePageSlot(AllNoted)[0];
}

/** Has a note written about each of `rows`, unless one tells of its last answer or question (`requests`) already. */
export function useWriteNotes(rows: readonly SelectionRow[], requests: readonly RequestView[]): void {
	const host = useHost();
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
	useSessionsBackTo(parked.map(({ session }) => session));

	const isBehind = ({ session, standing, upTo }: Parked, row: SelectionRow) =>
		idOfRow(row) === session && (standing === null || (fresh && upTo < momentOf(row, requests)));

	const isSeen = useSyncExternalStore(onVisibility, isVisible, isVisible);

	// Every open tab has this, and each would have the same notes written.
	useWriteNotes(isSeen ? (rows ?? []).filter((row) => parked.some((each) => isBehind(each, row))) : [], requests);

	useEffect(() => {
		for (const { session, standing, upTo } of parked) {
			const found = known[session];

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
	const found = await askHelper(host, session, async (helper, ctx) => helper.stand({}, ctx)).then(
		(standing) => ({ standing: standing ?? null, isReached: true }),
		() => ({ standing: null, isReached: false }),
	);

	slotOf(host, AllNoted).set((all) => ({ ...all, [session]: { upTo: epochOf(upTo), ...found } }));
}

/** Has a note written again that could not be. */
export function useWriteAgain(): (session: SessionId) => void {
	const [, setNoted] = usePageSlot(AllNoted);

	return (session) => {
		asked.delete(session);
		setNoted((all) => ({ ...all, [session]: undefined }));
	};
}
