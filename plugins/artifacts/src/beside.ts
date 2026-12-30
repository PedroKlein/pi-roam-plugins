// The open session's way to show an artifact beside its chat, for the large view, which stands outside the session's page.
import type { SessionId, ThingId, WorkspaceId } from "@earendil-works/pi-roam/v1";
import { useSessionSide } from "@earendil-works/pi-roam/v1/web/transcript";
import { useEffect } from "react";

const sides = new Map<WorkspaceId, (artifact: ThingId) => void>();

/** Lets the large view open artifacts beside this session's chat, for as long as it shows. */
export function useBeside(session: SessionId): void {
	const side = useSessionSide();

	useEffect(() => {
		if (side === undefined) {
			return undefined;
		}

		const show = (artifact: ThingId): void => {
			side.open(artifact);
		};

		sides.set(session, show);

		return () => {
			if (sides.get(session) === show) {
				sides.delete(session);
			}
		};
	}, [side, session]);
}

/** Shows an artifact beside the session's chat; false when that session isn't on the page. */
export function openBeside(session: WorkspaceId, artifact: ThingId): boolean {
	const open = sides.get(session);
	open?.(artifact);

	return open !== undefined;
}
