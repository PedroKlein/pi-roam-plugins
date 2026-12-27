// The plugin on a session's worker: the agents' tools for drawing a pet.
import { defineFacet } from "@earendil-works/pi-roam/v1";
import { thingTools } from "@earendil-works/pi-roam/v1/worker/harness";
import { Hatchery } from "./contract.ts";
import { HATCHERY_DESCRIPTION, HATCHERY_INSTRUCTIONS, hatcheryTools } from "./src/tools.ts";

export default defineFacet((_host, self) => {
	thingTools(self, Hatchery, {
		description: HATCHERY_DESCRIPTION,
		instructions: HATCHERY_INSTRUCTIONS,
		tools: hatcheryTools,
	});
});
