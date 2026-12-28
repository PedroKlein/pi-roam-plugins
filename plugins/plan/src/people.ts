// The people a step can be given to: those who may answer its question.
import type { ShareRow, Static } from "@earendil-works/pi-roam/v1";
import type { Who } from "../contract.ts";

export function answerers(rows: readonly Static<typeof ShareRow>[]): Who[] {
	return rows.flatMap(({ party, name, role }) =>
		party.kind === "person" && role !== "viewer" ? [{ person: party.person, name }] : [],
	);
}
