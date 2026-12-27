// The plugin on a session's worker: a coordinator's tools, and how it works.
import { defineFacet } from "@earendil-works/pi-roam/v1";
import { thingTools } from "@earendil-works/pi-roam/v1/worker/harness";
import { Desk } from "./contract.ts";
import { deskTools } from "./src/tools.ts";
import { DESCRIPTION, INSTRUCTIONS } from "./src/words.ts";

export default defineFacet((_host, self) => {
	thingTools(self, Desk, { description: DESCRIPTION, instructions: INSTRUCTIONS, tools: deskTools });
});
