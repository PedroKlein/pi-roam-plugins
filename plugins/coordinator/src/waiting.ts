// What waits for this person's answer, by the session that asks.
import { RequestInbox, type RequestView, type SessionId } from "@earendil-works/pi-roam/v1";
import { useAction, useHeld } from "@earendil-works/pi-roam/v1/web";
import { useEffect, useState } from "react";

export type Waiting = ReadonlyMap<SessionId, readonly RequestView[]>;

const READ = ["revision"] as const;
const PAGE = 100;
const NOTHING: Waiting = new Map();

/** The questions in the person's Inbox, the oldest first; none until it is read. */
export function useWaiting(): Waiting {
	const hold = useHeld(RequestInbox, {}, READ);
	const inbox = hold.kind === "ready" ? hold.held : undefined;
	const revision = inbox?.data.revision;
	// eslint-disable-next-line @typescript-eslint/unbound-method -- it stays the same function; only its type is a method
	const { overlap } = useAction(inbox);
	const [waiting, setWaiting] = useState(NOTHING);

	useEffect(() => {
		if (inbox === undefined || revision === undefined) {
			return undefined;
		}

		let current = true;

		void overlap(async (ctx) => inbox.plain.actionablePage({ limit: PAGE }, ctx)).then((read) => {
			if (current && read.kind === "done") {
				setWaiting(bySession(read.value.rows));
			}
		});

		return () => {
			current = false;
		};
	}, [inbox, revision, overlap]);

	return waiting;
}

function bySession(requests: readonly RequestView[]): Waiting {
	const waiting = new Map<SessionId, RequestView[]>();

	for (const request of requests.toSorted((a, b) => a.raisedAt - b.raisedAt)) {
		const session = request.conversation?.session;

		if (session !== undefined) {
			waiting.set(session, [...(waiting.get(session) ?? []), request]);
		}
	}

	return waiting;
}
