// The plugin on a session's worker: the agents' tools on decks, and what people said on them in the agent's prompt.
import { contribute, defineFacet } from "@earendil-works/pi-roam/v1";
import { getThingWith, SessionHarness, thingHarness, thingTools } from "@earendil-works/pi-roam/v1/worker/harness";
import { thingMention } from "@earendil-works/pi-roam/v1/worker/mentions";
import { Studios } from "./artifacts/studio.ts";
import { KindsInWords, runsOf } from "./artifacts/worker.ts";
import { type DeckId, DeckKind } from "./contract.ts";
import { presentationsPlugin } from "./plugin.ts";
import { DECK_DESCRIPTION, DECK_INSTRUCTIONS } from "./src/guide.ts";
import { deckSection, titleOf } from "./src/section.ts";
import { deckTools } from "./src/tools.ts";

export default defineFacet((host) => {
	contribute(host, presentationsPlugin.id("agent"), (self) => {
		const harness = self.registry(SessionHarness);
		const studios = self.registry(Studios);
		const runOf = runsOf(() => harness.value);

		thingHarness(self, DeckKind, (decks, objects) => ({ prompt: [deckSection(decks, objects, runOf)] }));
		thingMention(self, DeckKind);

		self.contribute(KindsInWords, {
			kind: DeckKind.name,
			describe: async (deck, ctx) => {
				const { name, slides } = await getThingWith(DeckKind, deck as DeckId, "read", ctx);

				return { name: name.value, piece: (id) => titleOf(slides.value, id) };
			},
		});

		thingTools(self, DeckKind, {
			description: DECK_DESCRIPTION,
			instructions: DECK_INSTRUCTIONS,
			tools: (objects) => deckTools(objects, runOf, () => studios.value),
		});
	});
});
