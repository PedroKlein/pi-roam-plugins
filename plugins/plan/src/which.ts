// Which plan a tool works on.
import {
	agentTool,
	type Ctx,
	described,
	idOf,
	invalid,
	opt,
	type PiRoamPrincipal,
	ThingsList,
	until,
} from "@earendil-works/pi-roam/v1";
import type { SessionObjects } from "@earendil-works/pi-roam/v1/worker/harness";
import { PlanId, PlanKind } from "../contract.ts";

export const Which = opt(described(PlanId, "Omit for your session's newest"));

/** `plan`, or without it the newest of the session itself. */
export async function planOf(
	plan: PlanId | undefined,
	{ here }: SessionObjects,
	ctx: Ctx<PiRoamPrincipal>,
): Promise<PlanId> {
	if (plan !== undefined) {
		return plan;
	}

	const { list } = await ctx.get(ThingsList, { workspace: here.info.value.workspace, kind: PlanKind.name, from: "" });
	const { rows } = await until(list, () => true, ctx);
	const row = rows.at(-1);
	const own = row === undefined ? undefined : idOf(PlanKind, row);

	if (own === undefined) {
		throw invalid(
			"args",
			`Your session has no plan. Make one with ${agentTool(PlanKind.name, "make")}, or give \`plan\`.`,
		);
	}

	return own;
}
