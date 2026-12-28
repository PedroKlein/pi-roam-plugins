// What the Browser switches in effect in a session say of its browsers, besides the tools: what becomes of the sign-ins
// when one closes, and whether Viewers see them live.
import {
	type Ctx,
	type IdOf,
	idOf,
	type PiRoamPrincipal,
	type SessionId,
	ThingsList,
} from "@earendil-works/pi-roam/v1";
import { ToolsKind } from "../contract.ts";
import type { SignIns } from "./agent-browser.ts";

/** The sign-ins of session `session`'s browsers: every session under the same switches shares them. */
export async function signInsOf(session: SessionId, ctx: Ctx<PiRoamPrincipal>): Promise<SignIns> {
	const { thing, off } = await switchesOf(session, ctx);

	return thing === undefined
		? { name: `pi-${session}`, keep: false }
		: { name: `pi-${thing}`, keep: off.includes("signout") };
}

/** Whether session `session`'s Viewers see its browsers live. */
export async function shownToViewers(session: SessionId, ctx: Ctx<PiRoamPrincipal>): Promise<boolean> {
	return !(await switchesOf(session, ctx)).off.includes("viewers");
}

interface Switches {
	readonly thing: IdOf<typeof ToolsKind> | undefined;
	readonly off: readonly string[];
}

async function switchesOf(session: SessionId, ctx: Ctx<PiRoamPrincipal>): Promise<Switches> {
	const things = await ctx.get(ThingsList, { workspace: session, kind: ToolsKind.name, from: "" });
	// The list and the switches are sent only while followed: one look, then let go.
	const listed = await things.list.watch(ctx);
	const nearest = listed.value.rows.findLast((row) => !row.hidden);
	await listed.stop();
	const thing = nearest === undefined ? undefined : idOf(ToolsKind, nearest);

	if (thing === undefined) {
		return { thing, off: [] };
	}

	const switches = await ctx.get(ToolsKind.contract, { workspace: session, thing });

	return { thing, off: switches.disabled?.value ?? [] };
}
