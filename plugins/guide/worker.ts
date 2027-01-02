// The plugin on a session's worker: the demo's scripted agent, and what a setup's agent is told and can say.
import { defineFacet, type IdOf } from "@earendil-works/pi-roam/v1";
import { thingHarness, thingTools } from "@earendil-works/pi-roam/v1/worker/harness";
import { ModelProviderCode } from "@earendil-works/pi-roam/v1/worker/providers";
import { Run, Stage } from "./contract.ts";
import { runSection } from "./src/instructions.ts";
import { stepTool } from "./src/run-tools.ts";
import { scripted } from "./src/scripted.ts";

export default defineFacet((_host, self) => {
	thingHarness(self, Stage);
	self.contribute(ModelProviderCode, [{ kind: Stage.name, load: async () => Promise.resolve(scripted()) }]);

	let session: IdOf<typeof Run> | undefined;

	thingHarness(self, Run, (runs) => {
		const own = runs.find(({ depth }) => depth === 0);
		session = own?.thing;

		return own === undefined ? {} : { prompt: [runSection(own.ref)] };
	});

	thingTools(self, Run, {
		description: "For Guide's own setup sessions.",
		tools: () => [stepTool(() => session)],
	});
});
