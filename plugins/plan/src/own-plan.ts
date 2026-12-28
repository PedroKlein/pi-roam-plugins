// The plan a session's own agent follows: the newest that lives in it.
import { idOf, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import { type Held, type Read, useThing, useThings } from "@earendil-works/pi-roam/v1/web";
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
