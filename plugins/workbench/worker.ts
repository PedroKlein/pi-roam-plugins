// The plugin on a session's worker: the agents' tools, and the session's models answering for a test Pi.
import { contribute, defineFacet } from "@earendil-works/pi-roam/v1";
import { defineExtension } from "@earendil-works/pi-roam/v1/worker";
import { HarnessPlugins, SessionHarness, thingTools } from "@earendil-works/pi-roam/v1/worker/harness";
import { BenchKind } from "./contract.ts";
import { workbenchPlugin } from "./plugin.ts";
import { AskModel, serveModels } from "./src/models.ts";
import { WORKBENCH_DESCRIPTION, WORKBENCH_INSTRUCTIONS, workbenchTools } from "./src/tools.ts";

export default defineFacet((host, facet) => {
	contribute(host, workbenchPlugin.id("agent"), (self) => {
		const harness = self.registry(SessionHarness);

		thingTools(self, BenchKind, {
			description: WORKBENCH_DESCRIPTION,
			instructions: WORKBENCH_INSTRUCTIONS,
			tools: (objects) => workbenchTools(objects, () => harness.value),
		});
	});

	facet.contribute(HarnessPlugins, [defineExtension({ name: workbenchPlugin.id("models"), tasks: [AskModel] })]);
	serveModels(host);
});
