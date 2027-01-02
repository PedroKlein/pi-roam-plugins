// The session whose worker this is: its agents reach only their own shelf and post.
import type { Ctx, PiRoamPrincipal, SessionId } from "@earendil-works/pi-roam/v1";

export function ownSession({ principal }: Ctx<PiRoamPrincipal>): SessionId {
	if (principal?.kind !== "worker") {
		throw new Error("Only a session's agents do this.");
	}

	return principal.session;
}
