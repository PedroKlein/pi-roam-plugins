import { PI_WORKSPACE, Pi, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import { useRolePlaces } from "@earendil-works/pi-roam/v1/web";

const FOR_SESSIONS = { containers: true, makes: SessionWorkspace } as const;

export interface PlaceHere {
	readonly place: WorkspaceId;
	readonly name: string;
}

/** Where the person may start a session, by path, and Pi itself last; `undefined` until known. */
export function usePlaces(): readonly PlaceHere[] | undefined {
	const list = useRolePlaces(PI_WORKSPACE, FOR_SESSIONS);

	if (list.kind !== "ready") {
		return undefined;
	}

	const isPi = ({ kind }: { readonly kind: string }) => kind === Pi.name;

	return list.rows
		.filter(({ kind }) => kind !== SessionWorkspace.name)
		.map(({ workspace, name, path, kind }) => ({
			place: workspace,
			name: [...path.slice(1, -1).map((above) => above.name), name].join(" / "),
			kind,
		}))
		.toSorted((a, b) => Number(isPi(a)) - Number(isPi(b)) || a.name.localeCompare(b.name));
}
