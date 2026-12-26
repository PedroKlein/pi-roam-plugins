// The page's texts, and those made of several of them.
import type { Messages, Translator } from "@earendil-works/pi-roam/v1";
import { useMessages } from "@earendil-works/pi-roam/v1/web";
import { messages } from "../messages.ts";
import type { Node } from "./tree.ts";

export type Words = typeof messages extends Messages<infer N, infer M> ? Translator<N, M> : never;

export function useWords(): Words {
	return useMessages(messages).t;
}

export function saidBy({ turn }: Node, t: Words): string {
	if (turn === undefined) {
		return t("newBranch");
	}

	return turn.said === "" ? t("noWords") : turn.said;
}

/** When a message was sent: the time today, the day before that. */
export function sentAt(at: number, t: Words): string {
	return new Date(at).toDateString() === new Date().toDateString() ? t("clock", at) : t("day", at);
}
