// What makes the open session one of Guide's.
import { idOf, type SessionId, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import { useThing, useThings } from "@earendil-works/pi-roam/v1/web";
import { Run, type Step, type Tour } from "../contract.ts";

const READ = ["tour", "step"] as const;

export interface RunHere {
	readonly tour: Tour;
	readonly step: Step;
}

/** `undefined` for another session, or until it is there. */
export function useRun(session: SessionId): RunHere | undefined {
	const workspace = session as string as WorkspaceId;
	const list = useThings(workspace, { kind: Run, from: "here" });
	const row = list.kind === "ready" ? list.rows[0] : undefined;
	const hold = useThing(Run, workspace, row === undefined ? undefined : idOf(Run, row), READ);

	return hold.kind === "ready" ? hold.held.data : undefined;
}
