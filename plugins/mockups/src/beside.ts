// The open session's way to show a mockup beside its chat, for the large view, which stands outside the session's page.
import type { SessionId, WorkspaceId } from "@earendil-works/pi-roam/v1";
import { useSessionSide } from "@earendil-works/pi-roam/v1/web/transcript";
import { useEffect } from "react";
import type { MockupId } from "../contract.ts";

const sides = new Map<WorkspaceId, (mockup: MockupId) => void>();

/** Lets the large view open mockups beside this session's chat, for as long as it shows. */
export function useBeside(session: SessionId): void {
	const side = useSessionSide();

	useEffect(() => {
		if (side === undefined) {
			return undefined;
		}

		const show = (mockup: MockupId): void => {
			side.open(mockup);
		};

		sides.set(session, show);

		return () => {
			if (sides.get(session) === show) {
				sides.delete(session);
			}
		};
	}, [side, session]);
}

/** Shows a mockup beside the session's chat; false when that session isn't on the page. */
export function openBeside(session: WorkspaceId, mockup: MockupId): boolean {
	const open = sides.get(session);
	open?.(mockup);

	return open !== undefined;
}
