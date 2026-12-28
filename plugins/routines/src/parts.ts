// The things a routine is made of, and the places they are in, as the server reads them.
import { type IdOf, idOf, ThingsList, until, Workspace, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import type { Agent, Check, CommandLine, RoamEvent, Rules, Schedule, Steps, Watch } from "../contract.ts";
import type { ServerCtx } from "./people.ts";

export type Part =
	| typeof Agent
	| typeof Check
	| typeof CommandLine
	| typeof RoamEvent
	| typeof Rules
	| typeof Schedule
	| typeof Steps
	| typeof Watch;

/** The things of `kind` in `routine`. */
export async function thingsOf<K extends Part>(
	kind: K,
	routine: WorkspaceId,
	ctx: ServerCtx,
): Promise<readonly IdOf<K>[]> {
	const { list } = await ctx.get(ThingsList, { workspace: routine, kind: kind.name, from: "here" });

	return (await until(list, () => true, ctx)).rows.flatMap((row) => idOf(kind, row) ?? []);
}

/** The first thing of `kind` in `routine`. */
export const thingOf = async <K extends Part>(
	kind: K,
	routine: WorkspaceId,
	ctx: ServerCtx,
): Promise<IdOf<K> | undefined> => (await thingsOf(kind, routine, ctx))[0];

/** Whether `inside` lies below `place` with nothing private on the way, so that who sees the place may see it. */
export async function isOpenIn(inside: WorkspaceId, place: WorkspaceId, ctx: ServerCtx): Promise<boolean> {
	const info = (await ctx.get(Workspace, { workspace: inside })).info.value;

	if (!info.present || info.private || info.parent === null) {
		return false;
	}

	return info.parent === place || isOpenIn(info.parent, place, ctx);
}
