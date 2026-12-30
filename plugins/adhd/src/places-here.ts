import { PI_WORKSPACE, Pi, RolePlaces, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import { useHeld } from "@earendil-works/pi-roam/v1/web";

const READ = ["list"] as const;

const UNDER = {
	under: PI_WORKSPACE,
	kind: "",
	containers: true,
	makes: SessionWorkspace.name,
	activity: false,
} as const;

export interface PlaceHere {
	readonly place: WorkspaceId;
	readonly name: string;
}

/** Where the person may start a session, by path, and Pi itself last; `undefined` until known. */
export function usePlaces(): readonly PlaceHere[] | undefined {
	const hold = useHeld(RolePlaces, UNDER, READ);

	if (hold.kind !== "ready") {
		return undefined;
	}

	const isPi = ({ kind }: { readonly kind: string }) => kind === Pi.name;

	return hold.held.data.list.rows
		.filter(({ kind }) => kind !== SessionWorkspace.name)
		.map(({ workspace, name, path, kind }) => ({
			place: workspace,
			name: [...path.slice(1, -1).map((above) => above.name), name].join(" / "),
			kind,
		}))
		.toSorted((a, b) => Number(isPi(a)) - Number(isPi(b)) || a.name.localeCompare(b.name));
}
