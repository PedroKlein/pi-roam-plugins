// The plugin on a session's worker: the agents' tools on mockups, and what people said on them in the agent's prompt.
import { contribute, defineFacet } from "@earendil-works/pi-roam/v1";
import { getThingWith, SessionHarness, thingHarness, thingTools } from "@earendil-works/pi-roam/v1/worker/harness";
import { thingMention } from "@earendil-works/pi-roam/v1/worker/mentions";
import { Studios } from "./artifacts/studio.ts";
import { KindsInWords } from "./artifacts/worker.ts";
import { type MockupId, MockupKind } from "./contract.ts";
import { mockupsPlugin } from "./plugin.ts";
import { MOCKUP_DESCRIPTION, MOCKUP_INSTRUCTIONS } from "./src/guide.ts";
import { mockupSection, runsOf, titleOf } from "./src/section.ts";
import { mockupTools } from "./src/tools.ts";

export default defineFacet((host) => {
	contribute(host, mockupsPlugin.id("agent"), (self) => {
		const harness = self.registry(SessionHarness);
		const studios = self.registry(Studios);
		const runOf = runsOf(() => harness.value);

		thingHarness(self, MockupKind, (mockups, objects) => ({
			prompt: [mockupSection(mockups, objects, runOf)],
		}));

		thingMention(self, MockupKind);

		self.contribute(KindsInWords, {
			kind: MockupKind.name,
			describe: async (mockup, ctx) => {
				const { name, screens } = await getThingWith(MockupKind, mockup as MockupId, "read", ctx);

				return { name: name.value, piece: (id) => titleOf(screens.value, id) };
			},
		});

		thingTools(self, MockupKind, {
			description: MOCKUP_DESCRIPTION,
			instructions: MOCKUP_INSTRUCTIONS,
			tools: (objects) => mockupTools(objects, runOf, () => studios.value),
		});
	});
});
