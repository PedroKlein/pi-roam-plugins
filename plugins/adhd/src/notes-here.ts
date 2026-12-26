import type { SessionId } from "@earendil-works/pi-roam/v1";
import { type Held, useHeld } from "@earendil-works/pi-roam/v1/web";
import { type Note, Notes } from "../contract.ts";

const READ = ["notes"] as const;

/** The person's own notes of a session, the oldest first, and what they may do with them. */
export interface NotesHere {
	readonly later: readonly Note[];
	readonly mine: readonly Note[];
	readonly send: NonNullable<Held<typeof Notes, typeof READ>["can"]["send"]>;
}

/** `undefined` until known, and for someone who may not write in the session. */
export function useNotesHere(session: SessionId): NotesHere | undefined {
	const hold = useHeld(Notes, { session }, READ);

	if (hold.kind !== "ready" || hold.held.can.send === undefined) {
		return undefined;
	}

	const { notes } = hold.held.data;

	return {
		later: notes.filter(({ whom }) => whom === "pi"),
		mine: notes.filter(({ whom }) => whom === "me"),
		send: hold.held.can.send,
	};
}
