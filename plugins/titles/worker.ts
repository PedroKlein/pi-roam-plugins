// The plugin on a session's worker: replaces the name Pi took from the first message with a short written title.
import { contribute, defineFacet } from "@earendil-works/pi-roam/v1";
import { defineExtension } from "@earendil-works/pi-roam/v1/worker";
import { HarnessPlugins } from "@earendil-works/pi-roam/v1/worker/harness";
import { titlesPlugin } from "./plugin.ts";
import { nameByTitle } from "./src/naming.ts";
import { WriteTitle } from "./src/writing.ts";

export default defineFacet((host) => {
	contribute(host, titlesPlugin.id("tasks"), (part) => {
		part.contribute(HarnessPlugins, [defineExtension({ name: titlesPlugin.id("agent"), tasks: [WriteTitle] })]);
	});

	nameByTitle(host);
});
