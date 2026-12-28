import type { HttpWrap } from "@earendil-works/pi-roam/v1/server";
import type { Setup } from "./file.ts";

const SIGN_IN = /^\/_(?:pi-roam|p4)\/sign-in\/([^/]*)/;
const INVITE = /^\/_(?:pi-roam|p4)\/invite(?:\/|$)/;

/**
 * Refuses every way in but the providers', whatever plugin offers it. The owner's link works only on the server itself,
 * where a person already needs access to the machine: it is the way in while a provider is down.
 */
export const onlyOidc = (setup: () => Setup | undefined): HttpWrap => ({
	name: "only-oidc",
	phase: "observe",
	scope: "all",
	wrap: async (request, next) => {
		const now = setup();

		if (now?.file === "none") {
			return next(request);
		}

		// Roam's router decodes a path before it matches: `/%69nvite/` is `/invite/`.
		const path = decodeURIComponent(request.path);
		const way = SIGN_IN.exec(path)?.[1];

		const allowed =
			way === "oidc" ||
			now?.providers.some((provider) => provider.way === way) === true ||
			(way === "owner" && request.provenance.kind === "local");

		if (INVITE.test(path) || (way !== undefined && !allowed)) {
			return { kind: "error", status: 404 };
		}

		return next(request);
	},
});
