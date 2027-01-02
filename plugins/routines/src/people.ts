// Who people are, and what they may do in a place, for the server.
import {
	type Ctx,
	callerKeyOf,
	forbidden,
	mayMake,
	type PersonId,
	type PiRoamPrincipal,
	type WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { People, type ServerRuntime, Things } from "@earendil-works/pi-roam/v1/server";
import { Routine, type Who } from "../contract.ts";

export type ServerCtx = Ctx<PiRoamPrincipal>;

export async function whoIs(person: PersonId, ctx: ServerCtx): Promise<Who> {
	return (await (await ctx.get(People, {})).named({ person }, ctx)) ?? { person, name: "" };
}

/** Whether `person` may make a routine in `place` now, which running one there takes too. */
export async function mayMakeIn(place: WorkspaceId, person: PersonId, ctx: ServerCtx): Promise<boolean> {
	const things = await ctx.get(Things, {});
	const callerKey = callerKeyOf({ kind: "person", person });
	const answer = await things.answerOf({ workspace: place, thing: place, callerKey }, ctx);

	return mayMake(answer?.makes ?? [], Routine);
}

/** Refuses everyone but this plugin's own server. */
export function onlyServer({ kind }: { readonly kind: string }): void {
	if (kind !== "server") {
		throw forbidden("Only the plugin's own clock does this.");
	}
}

/** Runs `work` as `who` would from their page, so every check is theirs. */
export async function asPerson<T>(
	runtime: ServerRuntime,
	{ person, name }: Who,
	work: (ctx: ServerCtx) => Promise<T>,
	ctx: ServerCtx,
): Promise<T> {
	return runtime.host.root(work, ctx, { principal: { kind: "person", person, name } });
}
