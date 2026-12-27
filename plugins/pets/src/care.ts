// Which pet looks after what: the one whose place is nearest above it, else the first one without a place.
import type { WorkspaceId } from "@earendil-works/pi-roam/v1";
import type { Owned } from "../contract.ts";

/** The pet that looks after a session, `above` being where it is, the innermost place first. */
export function keeperOf(pets: readonly Owned[], above: readonly WorkspaceId[]): Owned | undefined {
	for (const place of above) {
		const keeper = pets.find((each) => each.place === place);

		if (keeper !== undefined) {
			return keeper;
		}
	}

	return pets.find(({ place }) => place === null) ?? pets[0];
}
