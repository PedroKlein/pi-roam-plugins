import { bool, type JsonValue, obj, type Static, str } from "@earendil-works/pi-roam/v1";
import { TerminalId } from "@earendil-works/pi-roam/v1/terminals";

/** What a call that started or waits for a terminal keeps for its card. */
export const Started = obj({ terminal: TerminalId, name: str(), wakes: bool() });

export type Started = Static<typeof Started>;

export function subjectOf(_args: unknown, outcome?: { readonly structuredOutput: unknown }): Record<string, JsonValue> {
	const started = outcome?.structuredOutput as Started | undefined;

	return started === undefined ? {} : { ...started };
}
