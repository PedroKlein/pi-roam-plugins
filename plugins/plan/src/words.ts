// The page's texts, and those made of several of them.
import type { Messages, Translator } from "@earendil-works/pi-roam/v1";
import { useMessages } from "@earendil-works/pi-roam/v1/web";
import type { Part, Step } from "../contract.ts";
import { messages } from "../messages.ts";
import type { Me } from "./me.ts";
import { isClosed, partsOf } from "./steps.ts";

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

/** How the parts of `step`'s newest round stand; `all` counts those the script has yet to start too. */
export function countsOf(step: Step): { done: number; atWork: number; failed: number; toGo: number; all: number } {
	const parts = partsOf(step);
	const count = (status: Part["status"]) => parts.filter((part) => part.status === status).length;
	const all = Math.max(parts.length, step.of ?? 0);
	const [done, atWork, failed] = [count("done"), count("doing"), count("stuck")];

	return { done, atWork, failed, toGo: all - done - atWork - failed, all };
}

/** "9 of 16 done, 4 at work, 3 to go". */
export function partsText(step: Step, t: Words): string {
	const { done, atWork, failed, toGo, all } = countsOf(step);
	const { round = 1 } = step;
	const words: string[] = [];

	if (round > 1 && !isClosed(step)) {
		words.push(t("round", round));
	}

	if (all > 1) {
		words.push(t("doneOf", done, all));
	} else if (done > 0) {
		words.push(t("partsDone", done));
	}

	return [
		...words,
		...(atWork === 0 ? [] : [t("partsAtWork", atWork)]),
		...(failed === 0 ? [] : [t("partsFailed", failed)]),
		...(toGo === 0 ? [] : [t("partsToGo", toGo)]),
	].join(", ");
}
