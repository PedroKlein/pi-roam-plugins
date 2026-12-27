// The plugin on a session's worker: how a coordinator works, and its tools.
import { defineFacet } from "@earendil-works/pi-roam/v1";
import { thingHarness } from "@earendil-works/pi-roam/v1/worker/harness";
import { Desk } from "./contract.ts";
import { coordinatorSection } from "./src/section.ts";
import { deskTools } from "./src/tools.ts";

export default defineFacet((_host, self) => {
	thingHarness(self, Desk, (desks, objects) => {
		const own = desks.find(({ depth }) => depth === 0);

		return own === undefined ? {} : { prompt: [coordinatorSection(objects)], tools: deskTools(own.thing) };
	});
});
