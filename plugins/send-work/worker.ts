// The plugin on a session's worker: asks its model where a piece of work belongs.
import { allow, constant, contribute, defineFacet, deny } from "@earendil-works/pi-roam/v1";
import { defineExtension } from "@earendil-works/pi-roam/v1/worker";
import { HarnessPlugins } from "@earendil-works/pi-roam/v1/worker/harness";
import { Finder } from "./contract.ts";
import { sendWorkPlugin } from "./plugin.ts";
import { Ask, askModel } from "./src/asking.ts";

export default defineFacet((host) => {
	contribute(host, sendWorkPlugin.id("tasks"), (part) => {
		part.contribute(HarnessPlugins, [defineExtension({ name: sendWorkPlugin.id("agent"), tasks: [Ask] })]);
	});

	host.serve(Finder, (_params, _principal, _admitted, self) => ({ ask: askModel(self) }), {
		admit: (_params, principal) =>
			constant(principal.kind === "server" ? allow({}) : deny("only the plugin's own server code asks this")),
	});
});
