// The page's texts, and those made of several of them.
import type { Messages, Translator } from "@earendil-works/pi-roam/v1";
import { useMessages } from "@earendil-works/pi-roam/v1/web";
import type { Step } from "../contract.ts";
import { messages } from "../messages.ts";
import type { Me } from "./me.ts";

const MINUTE = 60_000;

export type Words = typeof messages extends Messages<infer N, infer M> ? Translator<N, M> : never;

export function useWords(): Words {
	return useMessages(messages).t;
}

export function took(ms: number, t: Words): string {
	const minutes = Math.round(ms / MINUTE);

	return minutes < 60 ? t("minutes", minutes) : t("hours", Math.floor(minutes / 60), minutes % 60);
}

/** What a finished plan came to. */
export function ended(steps: readonly Step[], t: Words): string {
	const skipped = steps.filter((step) => step.status === "skipped").length;

	return t("ended", steps.length - skipped, skipped);
}

/** What a closed step came to: its result, a person's answer, or why it was skipped. */
export function resultOf({ status, note, yours, doneBy }: Step, me: Pick<Me, "name">, t: Words): string | undefined {
	if (status === "skipped") {
		return note === undefined ? t("skippedPlain") : t("skippedWhy", note);
	}

	return note !== undefined && yours ? t("saidBy", doneBy === undefined ? t("you") : me.name(doneBy), note) : note;
}
