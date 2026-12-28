// The plugin on a session's worker: the agents' tools for drawing a pet, and what its model does for a pet.
import { defineFacet } from "@earendil-works/pi-roam/v1";
import { defineExtension } from "@earendil-works/pi-roam/v1/worker";
import { HarnessPlugins, thingTools } from "@earendil-works/pi-roam/v1/worker/harness";
import { Hatchery } from "./contract.ts";
import { petsPlugin } from "./plugin.ts";
import { serveBrain, Think } from "./src/brain.ts";
import { HATCHERY_DESCRIPTION, HATCHERY_INSTRUCTIONS, hatcheryTools } from "./src/tools.ts";

export default defineFacet((host, self) => {
	thingTools(self, Hatchery, {
		description: HATCHERY_DESCRIPTION,
		instructions: HATCHERY_INSTRUCTIONS,
		tools: hatcheryTools,
	});

	self.contribute(HarnessPlugins, [defineExtension({ name: petsPlugin.id("brain"), tasks: [Think] })]);
	serveBrain(host);
});
