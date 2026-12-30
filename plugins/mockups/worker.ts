// The plugin on a session's worker: the agents' tools on mockups, and what people said on them in the agent's prompt.
import { contribute, defineFacet } from "@earendil-works/pi-roam/v1";
import { getThingWith, SessionHarness, thingHarness, thingTools } from "@earendil-works/pi-roam/v1/worker/harness";
import { thingMention } from "@earendil-works/pi-roam/v1/worker/mentions";
import { KindsInWords } from "./artifacts/worker.ts";
import { type MockupId, MockupKind, SystemKind } from "./contract.ts";
import { mockupsPlugin } from "./plugin.ts";
import { MOCKUP_DESCRIPTION, MOCKUP_INSTRUCTIONS, SYSTEM_DESCRIPTION, SYSTEM_INSTRUCTIONS } from "./src/guide.ts";
import { mockupSection, runsOf, titleOf } from "./src/section.ts";
import { systemTools } from "./src/system-tools.ts";
import { mockupTools } from "./src/tools.ts";

export default defineFacet((host) => {
	contribute(host, mockupsPlugin.id("agent"), (self) => {
		const harness = self.registry(SessionHarness);
		const runOf = runsOf(() => harness.value);

		thingHarness(self, MockupKind, (mockups, objects) => ({
			prompt: [mockupSection(mockups, objects, runOf)],
		}));

		thingMention(self, MockupKind);
		thingMention(self, SystemKind);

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
			tools: (objects) => mockupTools(objects, runOf),
		});

		thingTools(self, SystemKind, {
			description: SYSTEM_DESCRIPTION,
			instructions: SYSTEM_INSTRUCTIONS,
			tools: systemTools,
		});
	});
});
