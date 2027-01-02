// The numbers in an answer. Pi Roam draws them as links to the page; here those of the session's sources become chips
// that open the Sources pane at the passage. A click with a modifier key still opens the page.
import type { SessionId } from "@earendil-works/pi-roam/v1";
import { useHeld, useMessages } from "@earendil-works/pi-roam/v1/web";
import { type ComposerButtonProps, useSessionSide } from "@earendil-works/pi-roam/v1/web/transcript";
import { type ReactNode, useEffect, useState, useSyncExternalStore } from "react";
import { type Source, Sources } from "../contract.ts";
import { messages } from "../messages.ts";
import { pageOf } from "./address.ts";
import { linkBareNumbers } from "./bare-numbers.ts";
import "./citations.css";
import { SourcesPart } from "./panes.ts";

/** Pi Roam's own marks, no API of it: around a chat with its message box, and around an answer's text. */
const CHAT = "[data-attach-drop]";
const ANSWER = "[data-transcript-markdown]";

const shown = new Map<SessionId, number>();
const listeners = new Set<() => void>();

/** Tells the answers of `session` which source its Sources pane shows open. */
export function showNumber(session: SessionId, number: number | undefined): void {
	if (number === undefined) {
		shown.delete(session);
	} else {
		shown.set(session, number);
	}

	for (const listener of listeners) {
		listener();
	}
}

const subscribe = (listener: () => void): (() => void) => {
	listeners.add(listener);

	return () => {
		listeners.delete(listener);
	};
};

export function Citations({ where }: ComposerButtonProps): ReactNode {
	return where.session === undefined ? null : <Chips key={where.session} session={where.session} />;
}

function Chips({ session }: { readonly session: SessionId }): ReactNode {
	const { t } = useMessages(messages);
	const side = useSessionSide();
	const hold = useHeld(Sources, { session }, ["sources"]);
	const sources = hold.kind === "ready" ? hold.held.data.sources : NONE;
	const number = useSyncExternalStore(subscribe, () => shown.get(session));
	const [host, setHost] = useState<HTMLSpanElement | null>(null);
	const chat = host?.closest<HTMLElement>(CHAT) ?? null;

	useEffect(() => (chat === null ? undefined : linkBareNumbers(chat, ANSWER, sources)), [chat, sources]);

	useEffect(() => {
		if (chat === null || sources.length === 0) {
			return undefined;
		}

		const mark = () => {
			for (const link of chat.querySelectorAll<HTMLAnchorElement>(`${ANSWER} a[href]`)) {
				const source = citedBy(link, sources);

				if (source === undefined) {
					link.removeAttribute("data-web-cite");
				} else {
					link.setAttribute("data-web-cite", source.number === number ? "on" : "");
					link.setAttribute("aria-label", t("showSource", String(source.number)));
					link.title = source.title;
				}
			}
		};

		const click = (event: MouseEvent) => {
			const link =
				event.target instanceof Element ? event.target.closest<HTMLAnchorElement>("a[data-web-cite]") : null;

			const source = link === null ? undefined : citedBy(link, sources);

			if (side === undefined || source === undefined || event.metaKey || event.ctrlKey || event.shiftKey) {
				return;
			}

			event.preventDefault();
			event.stopPropagation();
			side.open(SourcesPart, source.number);
		};

		mark();
		const observer = new MutationObserver(mark);
		observer.observe(chat, { childList: true, subtree: true, characterData: true });
		chat.addEventListener("click", click, true);

		return () => {
			observer.disconnect();
			chat.removeEventListener("click", click, true);
		};
	}, [chat, sources, number, side, t]);

	return <span hidden ref={setHost} />;
}

const NONE: readonly Source[] = [];

const citedBy = (link: HTMLAnchorElement, sources: readonly Source[]): Source | undefined => {
	const text = link.textContent;

	return /^\d{1,6}$/.test(text)
		? sources.find((source) => String(source.number) === text && source.id === pageOf(link.href))
		: undefined;
};
