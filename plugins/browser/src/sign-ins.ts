// What becomes of a browser's sign-ins when it closes, by the Browser switches in effect in its session.
import { type Ctx, idOf, type PiRoamPrincipal, type SessionId, ThingsList } from "@earendil-works/pi-roam/v1";
import { ToolsKind } from "../contract.ts";
import type { SignIns } from "./agent-browser.ts";

/** The sign-ins of session `session`'s browsers: every session under the same switches shares them. */
export async function signInsOf(session: SessionId, ctx: Ctx<PiRoamPrincipal>): Promise<SignIns> {
	const things = await ctx.get(ThingsList, { workspace: session, kind: ToolsKind.name, from: "" });
	// The list and the switches are sent only while followed: one look, then let go.
	const listed = await things.list.watch(ctx);
	const nearest = listed.value.rows.findLast((row) => !row.hidden);
	await listed.stop();
	const thing = nearest === undefined ? undefined : idOf(ToolsKind, nearest);

	if (thing === undefined) {
		return { name: `pi-${session}`, keep: false };
	}

	const switches = await ctx.get(ToolsKind.contract, { workspace: session, thing });

	return { name: `pi-${thing}`, keep: switches.disabled?.value.includes("signout") === true };
}
