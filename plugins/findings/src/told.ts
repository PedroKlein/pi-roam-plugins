// What a call did to a review, as its card in the conversation shows it. A settled script keeps only this of a call.
import { int, type JsonValue, lit, obj, type Static, str, union } from "@earendil-works/pi-roam/v1";
import { ReviewId } from "../contract.ts";

export const Told = union([
	obj({ kind: lit("found"), review: ReviewId, round: int() }),
	obj({ kind: lit("fixed"), review: ReviewId, title: str(), lines: int() }),
]);

export type Told = Static<typeof Told>;

/** What a call's card needs, from its answer. */
export function subjectOf(_args: unknown, outcome?: { readonly structuredOutput: unknown }): Record<string, JsonValue> {
	const told = (outcome?.structuredOutput as { told?: Told } | undefined)?.told;

	return told === undefined ? {} : { told };
}
