// What the conversation's card of a mockup needs from the call it stands for.
import { checkValue, int, type JsonValue, obj, opt, type Static, str } from "@earendil-works/pi-roam/v1";
import type { ItemCall } from "@earendil-works/pi-roam/v1/web/transcript";
import { MockupId } from "../contract.ts";

/** The mockup a call showed, the round it was in then, and the card it left, which calls from before cards had ids lack. */
export const Told = obj({ mockup: MockupId, round: int(), card: opt(str()) });

/** What a call showed: its kept subject, or its answer while its script still runs. */
export function toldBy({ subject, output }: ItemCall): Static<typeof Told> | undefined {
	const told = subject?.["told"] ?? answerOf(output);

	return checkValue(Told, told) === undefined ? (told as Static<typeof Told>) : undefined;
}

function answerOf(output = ""): unknown {
	try {
		return JSON.parse(output);
	} catch {
		return undefined;
	}
}

export function subjectOf(_args: unknown, outcome?: { readonly structuredOutput: unknown }): Record<string, JsonValue> {
	return outcome === undefined ? {} : { told: outcome.structuredOutput as Static<typeof Told> };
}
