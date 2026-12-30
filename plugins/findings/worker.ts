// The plugin on a session's worker: the agents' tools, and the fixes people chose in the main agent's prompt.
import { contribute, defineFacet } from "@earendil-works/pi-roam/v1";
import { SessionHarness, thingHarness, thingTools } from "@earendil-works/pi-roam/v1/worker/harness";
import { ReviewKind } from "./contract.ts";
import { findingsPlugin } from "./plugin.ts";
import { findingsSection } from "./src/section.ts";
import { FINDINGS_DESCRIPTION, FINDINGS_INSTRUCTIONS, findingsTools } from "./src/tools.ts";

export default defineFacet((host) => {
	contribute(host, findingsPlugin.id("agent"), (self) => {
		const harness = self.registry(SessionHarness);

		thingHarness(self, ReviewKind, (reviews, objects) => ({ prompt: [findingsSection(reviews, objects)] }));

		thingTools(self, ReviewKind, {
			description: FINDINGS_DESCRIPTION,
			instructions: FINDINGS_INSTRUCTIONS,
			tools: (objects) => findingsTools(objects, () => harness.value),
		});
	});
});
