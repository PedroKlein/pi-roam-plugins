import type { SessionId } from "@earendil-works/pi-roam/v1";
import { plugin, type RouteShape } from "@earendil-works/pi-roam/v1/web";
import { planPlugin } from "../plugin.ts";

/** Where the templates show, over the session they are used in. */
export const TemplatesRoute = plugin(planPlugin.name).modalRoute("templates");

export const sessionRoute: RouteShape<SessionId> = {
	parse: ([session, ...inner]) => (session === undefined ? undefined : { value: session as SessionId, inner }),
	format: (session) => [session],
};
