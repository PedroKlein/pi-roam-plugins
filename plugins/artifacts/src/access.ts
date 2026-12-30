// What someone may do about an artifact: what they may do on the thing itself.
import {
	type Admission,
	allow,
	deny,
	type PiRoamPrincipal,
	type Self,
	type ThingId,
	type Watchable,
	type WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { callerKey, Gives } from "@earendil-works/pi-roam/v1/server";

const TICKS = ["read", "join", "edit"] as const;

type Tick = (typeof TICKS)[number];

/** Gives the ticks someone has on the thing itself. */
export const withOwnTicks = (
	{ workspace, artifact }: { readonly workspace: WorkspaceId; readonly artifact: ThingId },
	principal: PiRoamPrincipal,
	self: Pick<Self<PiRoamPrincipal>, "get" | "derive">,
): Watchable<Admission<{ readonly granted: readonly Tick[] }>> =>
	self.derive([ticksOn(workspace, artifact, principal, self)], ([ticks]) =>
		ticks.length === 0 ? deny("no access to this artifact") : allow({ granted: ticks }),
	);

export function ticksOn(
	workspace: WorkspaceId,
	artifact: ThingId,
	principal: PiRoamPrincipal,
	self: Pick<Self<PiRoamPrincipal>, "get" | "derive">,
): Watchable<Tick[]> {
	const { answers } = self.get(Gives, { workspace, callerKey: callerKey(principal) });

	return self.derive([answers], ([given]) => {
		const has: readonly string[] = Object.hasOwn(given, artifact) ? (given[artifact]?.ticks ?? []) : [];

		return TICKS.filter((tick) => has.includes(tick));
	});
}
