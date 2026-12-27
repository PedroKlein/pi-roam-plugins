import { PI_WORKSPACE, Pi, RolePlaces, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import { useHeld } from "@earendil-works/pi-roam/v1/web";
import { Routine } from "../contract.ts";

const READ = ["list"] as const;
const UNDER = { under: PI_WORKSPACE, kind: "", containers: true, makes: Routine.name, activity: false } as const;

/** A place a routine may be made in. */
export interface PlaceHere {
	readonly place: WorkspaceId;
	readonly name: string;
}

/** Where the person may make a routine, by path; nothing until known. */
export function usePlaces(): readonly PlaceHere[] | undefined {
	const hold = useHeld(RolePlaces, UNDER, READ);

	if (hold.kind !== "ready") {
		return undefined;
	}

	return hold.held.data.list.rows
		.filter(({ kind }) => kind !== Routine.name && kind !== Pi.name)
		.map(({ workspace, name, path }) => ({
			place: workspace,
			name: [...path.slice(1, -1).map((above) => above.name), name].join(" / "),
		}))
		.sort((a, b) => a.name.localeCompare(b.name));
}
