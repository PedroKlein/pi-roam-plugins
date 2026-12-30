import type { Messages, Translator } from "@earendil-works/pi-roam/v1";
import { useMessages } from "@earendil-works/pi-roam/v1/web";
import { messages } from "../messages.ts";
import type { TerminalRow } from "./roam-terminals.ts";

export type Words = typeof messages extends Messages<infer N, infer M> ? Translator<N, M> : never;

export function useWords(): Words {
	return useMessages(messages).t;
}

export function nameOf({ name, number }: Pick<TerminalRow, "name" | "number">, t: Words): string {
	return name === "" ? t("terminalNumber", number) : name;
}

/** How long something runs, as short as it can be said. */
export function sinceWords(ms: number): string {
	const minutes = Math.floor(ms / 60_000);

	if (minutes < 1) {
		return `${String(Math.max(0, Math.floor(ms / 1000)))} s`;
	}

	return minutes < 60 ? `${String(minutes)} min` : `${String(Math.floor(minutes / 60))} h ${String(minutes % 60)} min`;
}
