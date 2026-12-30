// The way from the window, which stands outside the session's page, back into it: a terminal beside the chat, and lines
// in the message box. And whether the window is open.
import type { SessionId } from "@earendil-works/pi-roam/v1";
import type { TerminalId } from "@earendil-works/pi-roam/v1/terminals";
import { useEffect, useSyncExternalStore } from "react";

/** Lines of a terminal for the message box. */
export interface Lines {
	readonly from: string;
	readonly text: string;
}

export interface Chat {
	readonly showBeside: (terminal: TerminalId) => void;
	readonly say: (lines: Lines) => void;
}

const shown = new Map<SessionId, Set<Partial<Chat>>>();

/** Lets others reach a part of the session's page until the answered function runs. */
export function chatShown(session: SessionId, part: Partial<Chat>): () => void {
	const parts = shown.get(session) ?? new Set();
	shown.set(session, parts.add(part));

	return () => {
		parts.delete(part);
	};
}

/** What of the session's page is shown now. */
export function chatOf(session: SessionId): Partial<Chat> {
	return Object.assign({}, ...(shown.get(session) ?? [])) as Partial<Chat>;
}

let windows = 0;
const watchers = new Set<() => void>();

function countWindow(by: number): void {
	windows += by;

	for (const tell of watchers) {
		tell();
	}
}

/** For the window, as long as it is open. */
export function useWindowOpen(): void {
	useEffect(() => {
		countWindow(1);

		return () => {
			countWindow(-1);
		};
	}, []);
}

/** Whether the window is open: a terminal has one size, so only one place draws it at a time. */
export function useIsWindowOpen(): boolean {
	return useSyncExternalStore(
		(tell) => {
			watchers.add(tell);

			return () => {
				watchers.delete(tell);
			};
		},
		() => windows > 0,
	);
}
