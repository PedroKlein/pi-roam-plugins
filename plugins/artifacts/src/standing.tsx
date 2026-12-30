// What the comments' list, their threads and the message box share: where each thread stands, which comments are ticked
// to be sent, and the names in what people wrote.
import { plugin, useMessages, usePageSlot } from "@earendil-works/pi-roam/v1/web";
import { Fragment, type ReactNode, useMemo } from "react";
import { messages } from "../messages.ts";
import type { Line } from "../share/contract.ts";
import { artifactsPlugin } from "../share/plugin.ts";
import type { People } from "../share/web.tsx";
import styles from "./comments.module.css";

/**
 * `unsent`: Pi doesn't know all of it. `waiting`: someone was asked. `sent`: Pi has it and didn't answer yet.
 * `asked`: a question of Pi's. `answered`: by Pi.
 */
export type Standing = "unsent" | "waiting" | "sent" | "asked" | "answered" | "resolved";

export function standingOf({ resolved, asks, heard, first, last }: Line): Standing {
	if (resolved) {
		return "resolved";
	}

	if (asks.length > 0) {
		return "waiting";
	}

	if (!heard) {
		return "unsent";
	}

	if (!last.by.agent) {
		return "sent";
	}

	return first.by.agent ? "asked" : "answered";
}

/** What people ticked or cleared themselves; their own comments are ticked otherwise. */
const Ticks = plugin(artifactsPlugin.name).pageSlot<Readonly<Record<string, boolean>>>("ticks", { initial: {} });

/** The comments that go to Pi together, and a way to choose them. */
export function useTicks(
	comments: readonly Line[],
	me: string,
): { readonly ticked: readonly string[]; readonly tick: (comment: string, isOn: boolean) => void } {
	const [chosen, choose] = usePageSlot(Ticks);

	return {
		ticked: comments
			.filter((line) => standingOf(line) === "unsent" && (chosen[line.id] ?? line.first.by.key === me))
			.map(({ id }) => id),
		tick: (comment, isOn) => {
			choose((before) => ({ ...before, [comment]: isOn }));
		},
	};
}

/** What people wrote, with the names they mentioned set off. */
export function Text({ children, people }: { readonly children: string; readonly people: People }): ReactNode {
	const { t } = useMessages(messages);
	const pi = t("pi");
	const names = useMemo(() => [pi, ...people.names].toSorted((a, b) => b.length - a.length), [pi, people.names]);

	return partsOf(children, names).map(({ text, isName }, at) => (
		// biome-ignore lint/suspicious/noArrayIndexKey: parts of one fixed text
		<Fragment key={at}>{isName ? <span className={styles["at"]}>{text}</span> : text}</Fragment>
	));
}

/** `text` cut at each "@name" of `names`, the longest of which come first. */
function partsOf(
	text: string,
	names: readonly string[],
): readonly { readonly text: string; readonly isName: boolean }[] {
	const known = names.map((name) => name.replaceAll(/[.*+?^${}()|[\]\\]/gu, "\\$&")).join("|");

	return text
		.split(new RegExp(`(?<=^|[\\s(])(@(?:${known}))(?![\\p{L}\\p{N}])`, "gu"))
		.map((part, at) => ({ text: part, isName: at % 2 === 1 }))
		.filter((part) => part.text !== "");
}

/** Those of `names` that `text` mentions. */
export function mentionedIn(text: string, names: readonly string[]): readonly string[] {
	const longest = names.toSorted((a, b) => b.length - a.length);

	return partsOf(text, longest)
		.filter(({ isName }) => isName)
		.map((part) => part.text.slice(1));
}
