// The session something is kept from.
import { type SessionId, sessionOf, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import { useWorkspace } from "@earendil-works/pi-roam/v1/web";
import { useRoute } from "@earendil-works/pi-roam/v1/web/kit";
import type { From } from "../contract.ts";

const INFO = ["info"] as const;
/** The coding app's own segment for its Inbox. */
const INBOX = "~inbox";

/** `session` with its name and the name of the place it is in; `undefined` until known. */
export function useFrom(session: SessionId | undefined): From | undefined {
	const own = useWorkspace(session, INFO);
	const info = own.kind === "ready" ? own.held.data.info : undefined;
	const around = useWorkspace(info?.parent ?? undefined, INFO);

	if (session === undefined || info?.kind !== SessionWorkspace.name) {
		return undefined;
	}

	return { session, name: info.name, place: around.kind === "ready" ? around.held.data.info.name : "" };
}

/** The place or session the page shows, if it shows one. */
export function useShown(): WorkspaceId | undefined {
	const route = useRoute();

	// The Inbox keeps the address of the last session, but shows none.
	const isInbox = "piece" in route && route.piece[0] === INBOX;

	return !isInbox && "target" in route && route.target.kind === "workspace" ? route.target.workspace : undefined;
}

/** The session the page shows, if it shows one. */
export function useSessionHere(): From | undefined {
	const shown = useShown();

	return useFrom(shown === undefined ? undefined : sessionOf(shown));
}
