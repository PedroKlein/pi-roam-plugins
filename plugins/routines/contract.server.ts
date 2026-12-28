// What other plugins' server code adds to Routines.
import type { Template } from "./contract.ts";
import { routinesPlugin } from "./plugin.ts";

/** Templates a plugin brings, for everyone to start from. */
export const RoutineTemplates = routinesPlugin.registry<readonly Template[], readonly Template[]>("templates", {
	version: 1,
});
