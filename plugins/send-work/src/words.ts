// How places, reasons and times read.
import type { Messages, Translator } from "@earendil-works/pi-roam/v1";
import { DAY_MS, type Option, type Reason, type Shortcut } from "../contract.ts";
import type { messages } from "../messages.ts";

export type Words = typeof messages extends Messages<infer N, infer M> ? Translator<N, M> : never;

const HOUR_MS = 3_600_000;

/** The last part of a repo's `host/owner/repo`. */
export const repoName = (repo: string): string => repo.slice(repo.lastIndexOf("/") + 1);

/** An option's own name: a place's with its repo, or a session's. */
export function nameOf({ to, name }: Option, t: Words): string {
	if (to.kind === "temporary") {
		return t("temporary");
	}

	return to.kind === "place" && to.repo !== "" ? `${name}, ${repoName(to.repo)}` : name;
}

export function whyOf(reason: Reason, t: Words): string {
	switch (reason.kind) {
		case "named":
			return t("named", reason.name);
		case "words":
			return reason.words;
		case "chosen":
			return t("chosen");
	}
}

/** What going to `to` means. */
export function meansOf({ to }: Option, t: Words): string {
	switch (to.kind) {
		case "temporary":
			return t("temporaryHint");
		case "session":
			return t("goesOn");
		case "place":
			return to.repo === "" ? t("newSession") : t("newSessionIn", repoName(to.repo));
	}
}

export function leftOf(ms: number, t: Words): string {
	if (ms < HOUR_MS / 2) {
		return t("endsSoon");
	}

	return ms > 2 * DAY_MS ? t("daysLeft", Math.round(ms / DAY_MS)) : t("hoursLeft", Math.round(ms / HOUR_MS));
}

/** A shortcut as a Mac writes it. */
export function keysOf({ control, option, shift, command, code }: Shortcut): string {
	const signs = `${control ? "⌃" : ""}${option ? "⌥" : ""}${shift ? "⇧" : ""}${command ? "⌘" : ""}`;

	return `${signs} ${code.replace(/^(?:Key|Digit)/, "")}`;
}
