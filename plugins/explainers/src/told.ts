// What the conversation's card of a explainer needs from the call it stands for.
import { checkValue, int, type JsonValue, obj, type Static, str } from "@earendil-works/pi-roam/v1";
import type { ItemCall } from "@earendil-works/pi-roam/v1/web/transcript";
import { ExplainerId } from "../contract.ts";

/** The explainer a call showed, the round it was in then, and the card it left. */
export const Told = obj({ explainer: ExplainerId, round: int(), card: str() });

/** What a call showed: its kept subject, or its answer while its script still runs. */
export function toldBy({ subject, output, details }: ItemCall): Static<typeof Told> | undefined {
	const told = subject?.["told"] ?? (details as { told?: unknown } | undefined)?.told ?? answerOf(output);

	return checkValue(Told, told) === undefined ? (told as Static<typeof Told>) : undefined;
}

function answerOf(output: string | undefined): unknown {
	try {
		return (JSON.parse(output ?? "{}") as { told?: unknown }).told;
	} catch {
		return undefined;
	}
}

export function subjectOf(_args: unknown, outcome?: { readonly structuredOutput: unknown }): Record<string, JsonValue> {
	const told = (outcome?.structuredOutput as { told?: Static<typeof Told> } | undefined)?.told;

	return told === undefined ? {} : { told };
}
