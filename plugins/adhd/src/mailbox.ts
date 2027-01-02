// Hands something from one part of a session's page to another, and keeps it until the part that takes it is shown.
import type { SessionId } from "@earendil-works/pi-roam/v1";

/** Text for the main chat's message box. */
export const toChat = mailbox<{ readonly id: string; readonly markdown: string }>();

/** What a new session's message box starts with. */
export const toDraft = mailbox<string>();

/** What the side chat's message box starts with: a passage to ask about, or nothing but the focus. */
export const toSide = mailbox<{ readonly passage?: string }>();

/** What waits for one kind of part, by session. */
function mailbox<T>() {
	const waiting = new Map<SessionId, T>();
	const takers = new Map<SessionId, (item: T) => void>();
	const listeners = new Set<() => void>();

	const changed = () => {
		for (const listener of listeners) {
			listener();
		}
	};

	return {
		give: (session: SessionId, item: T) => {
			const taker = takers.get(session);

			if (taker === undefined) {
				waiting.set(session, item);
			} else {
				taker(item);
			}
		},
		/** Takes what waits and what comes from now on; answers the stop. */
		take: (session: SessionId, taker: (item: T) => void) => {
			takers.set(session, taker);
			const item = waiting.get(session);
			waiting.delete(session);

			if (item !== undefined) {
				taker(item);
			}

			changed();

			return () => {
				if (takers.get(session) === taker) {
					takers.delete(session);
					changed();
				}
			};
		},
		isTaken: (session: SessionId) => takers.has(session),
		subscribe: (listener: () => void) => {
			listeners.add(listener);

			return () => {
				listeners.delete(listener);
			};
		},
	};
}
