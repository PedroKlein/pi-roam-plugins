// Which run a call made, for its card in the conversation. A settled script keeps only this of a call.
import { bool, EpochMs, type JsonValue, obj, type Static } from "@earendil-works/pi-roam/v1";
import { BenchId, What } from "../contract.ts";

export const Told = obj({ bench: BenchId, what: What, at: EpochMs, failed: bool() });

export type Told = Static<typeof Told>;

export function subjectOf(_args: unknown, outcome?: { readonly structuredOutput: unknown }): Record<string, JsonValue> {
	const told = (outcome?.structuredOutput as { told?: Told } | undefined)?.told;

	return told === undefined ? {} : { told };
}
