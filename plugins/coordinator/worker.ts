// The plugin on a session's worker: how a coordinator works, and its tools.
import { contribute, defineFacet } from "@earendil-works/pi-roam/v1";
import { defineExtension } from "@earendil-works/pi-roam/v1/worker";
import { HarnessPlugins, thingHarness } from "@earendil-works/pi-roam/v1/worker/harness";
import { Desk } from "./contract.ts";
import { coordinatorPlugin } from "./plugin.ts";
import { postTools } from "./src/post-tools.ts";
import { Posting } from "./src/posting.ts";
import { coordinatorSection } from "./src/section.ts";
import { ownSummary } from "./src/summary.ts";
import { deskTools } from "./src/tools.ts";

export default defineFacet((host, self) => {
	contribute(host, coordinatorPlugin.id("tasks"), (part) => {
		part.contribute(HarnessPlugins, [defineExtension({ name: coordinatorPlugin.id("agent"), tasks: [Posting] })]);
	});

	const hooks = ownSummary(host);

	thingHarness(self, Desk, (desks, objects) => {
		const own = desks.find(({ depth }) => depth === 0);

		return own === undefined
			? {}
			: {
					prompt: [coordinatorSection(objects)],
					tools: [...deskTools(own.thing), ...postTools],
					hooks: hooks(own.thing, objects),
				};
	});
});
