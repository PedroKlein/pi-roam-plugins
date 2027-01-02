// Loaded before the bench: has it run on the Pi Roam in `WORKBENCH_ROAM`, the one that runs now or another version,
// wherever this plugin's folder lives.
import { registerHooks } from "node:module";
import { join, sep } from "node:path";
import { pathToFileURL } from "node:url";

const roam = process.env["WORKBENCH_ROAM"] ?? "";
const parentURL = pathToFileURL(join(roam, "bench.js")).href;

registerHooks({
	resolve: (specifier, context, next) =>
		specifier.startsWith("@earendil-works/") && context.parentURL?.includes(`${sep}node_modules${sep}`) !== true
			? next(specifier, { ...context, parentURL })
			: next(specifier, context),
});

await import("@earendil-works/pi-roam/v1/testing/register");
