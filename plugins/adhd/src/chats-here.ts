import type { SessionId } from "@earendil-works/pi-roam/v1";
import { type Held, useHeld } from "@earendil-works/pi-roam/v1/web";
import { type SideChat, SideChats } from "../contract.ts";

const READ = ["chats"] as const;

type Send = NonNullable<Held<typeof SideChats, typeof READ>["can"]["send"]>;

/** The person's own side chats of `session`, the newest first, and what they may do with them. */
export interface ChatsHere {
	readonly chats: readonly SideChat[];
	readonly send: Send;
}

/** `undefined` until known, and for someone who may not write in the session. */
export function useChatsHere(session: SessionId): ChatsHere | undefined {
	const hold = useHeld(SideChats, { session }, READ);

	if (hold.kind !== "ready" || hold.held.can.send === undefined) {
		return undefined;
	}

	const chats = [...hold.held.data.chats].sort((a, b) => b.askedAt - a.askedAt);

	return { chats, send: hold.held.can.send };
}

/** Whether `chat` answered something its person hasn't seen. */
export function isNew(chat: SideChat): boolean {
	return chat.answeredAt !== null && chat.answeredAt > (chat.seen ?? 0);
}

/** Whether `chat` answered what it was asked last. */
export function isAnswered(chat: SideChat): boolean {
	return chat.answeredAt !== null && chat.answeredAt >= chat.askedAt;
}
