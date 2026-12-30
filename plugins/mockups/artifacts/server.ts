// What a kind's server code needs to know of a caller.
import { type Caller, type Ctx, callerKeyOf, forbidden, type PiRoamPrincipal } from "@earendil-works/pi-roam/v1";
import type { Author } from "./contract.ts";

export function mustBeAgent(caller: Caller): void {
	if (caller.kind !== "agent") {
		throw forbidden("Only a session's agents do this.");
	}
}

export function authorOf(caller: Caller, ctx: Ctx<PiRoamPrincipal>): Author {
	const name = ctx.principal?.kind === "person" ? ctx.principal.name : "Pi";

	return { key: callerKeyOf(caller), name, agent: caller.kind !== "person" };
}
