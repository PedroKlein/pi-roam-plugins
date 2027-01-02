// The plan a session's own agent follows: the newest that lives in it, and how the chat opens one.
import { idOf, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import { type Held, type Read, useLinks, useThing, useThings } from "@earendil-works/pi-roam/v1/web";
import { useSessionSide } from "@earendil-works/pi-roam/v1/web/transcript";
import { type PlanId, PlanKind } from "../contract.ts";

type Contract = (typeof PlanKind)["contract"];

export interface OwnPlan<R extends Read<Contract>> {
	readonly plan: PlanId;
	readonly held: Held<Contract, R>;
}

export function useOwnPlan<const R extends Read<Contract>>(session: WorkspaceId, read: R): OwnPlan<R> | undefined {
	const listed = useThings(session, { kind: PlanKind });
	const row = listed.kind === "ready" ? listed.rows.findLast(({ from }) => from === null) : undefined;
	const plan = row === undefined ? undefined : idOf(PlanKind, row);
	const hold = useThing(PlanKind, session, plan, read);

	return plan !== undefined && hold.kind === "ready" ? { plan, held: hold.held } : undefined;
}

/** Opens `plan` beside the chat, or on its own where there is no room for that. */
export function useOpenPlan(session: WorkspaceId, plan: PlanId): () => void {
	const side = useSessionSide();
	const links = useLinks();

	return () => {
		if (side === undefined) {
			links.open({ kind: "thing", workspace: session, thing: plan });
		} else {
			side.open(plan);
		}
	};
}
