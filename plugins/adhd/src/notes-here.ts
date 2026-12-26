import type { Context, SessionId } from "@earendil-works/pi-roam/v1";
import { uuidv7 } from "@earendil-works/pi-roam/v1";
import type { SendPart } from "@earendil-works/pi-roam/v1/sessions";
import type { Kept } from "../contract.ts";
import { type DeskHere, useDesk } from "./desk-here.ts";
import { useFrom } from "./session-here.ts";

/** What the person kept in a session, the oldest first, and what they may do with it. */
export interface NotesHere {
	readonly later: readonly Kept[];
	readonly mine: readonly Kept[];
	readonly keep: (drawer: "message" | "note", parts: SendPart[], context: Context) => Promise<null>;
	readonly send: DeskHere["send"];
}

/** `undefined` until known, and for someone who isn't signed in as a person. */
export function useNotesHere(session: SessionId): NotesHere | undefined {
	const desk = useDesk();
	const from = useFrom(session);

	if (desk === undefined || from === undefined) {
		return undefined;
	}

	const kept = desk.waiting.get(session) ?? [];

	return {
		later: kept.filter(({ drawer }) => drawer === "message"),
		mine: kept.filter(({ drawer }) => drawer === "note"),
		keep: async (drawer, parts, context) => desk.send.keep({ id: uuidv7(), drawer, parts, from }, context),
		send: desk.send,
	};
}
