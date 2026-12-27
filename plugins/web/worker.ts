// Web on a session's worker: the agents' tools, and what people want of the session's sources.
import { contribute, defineFacet } from "@earendil-works/pi-roam/v1";
import { defineExtension, WorkerRuntime } from "@earendil-works/pi-roam/v1/worker";
import { HarnessPlugins, thingHarness } from "@earendil-works/pi-roam/v1/worker/harness";
import { WebKind } from "./contract.ts";
import { webPlugin } from "./plugin.ts";
import { Asking } from "./src/asking.ts";
import { wishesSection } from "./src/section.ts";
import { WEB_DESCRIPTION, WEB_INSTRUCTIONS, webTools } from "./src/tools.ts";

export default defineFacet((host) => {
	contribute(host, webPlugin.id("tasks"), (part) => {
		part.contribute(HarnessPlugins, [defineExtension({ name: webPlugin.id("agent"), tasks: [Asking] })]);
	});

	contribute(host, webPlugin.id("tools"), (part) => {
		const { session } = part.registry(WorkerRuntime).value;

		thingHarness(part, WebKind, (things) => {
			const nearest = things.at(-1);

			return nearest === undefined
				? {}
				: {
						description: WEB_DESCRIPTION,
						instructions: WEB_INSTRUCTIONS,
						prompt: [wishesSection(session)],
						tools: webTools(nearest, session),
					};
		});
	});
});
