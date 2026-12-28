// The plugin on a session's worker: what the conversation's repo reads in its prompt, and the agents' tools.
import { contribute, defineFacet } from "@earendil-works/pi-roam/v1";
import { conversationKey } from "@earendil-works/pi-roam/v1/harness";
import { SessionHarness, thingHarness } from "@earendil-works/pi-roam/v1/worker/harness";
import { ReadsKind } from "./contract.ts";
import { reposPlugin } from "./plugin.ts";
import { type WhereOf, whereAt } from "./src/here.ts";
import { readsSection } from "./src/section.ts";
import { READS_DESCRIPTION, READS_INSTRUCTIONS, readsTools } from "./src/tools.ts";

export default defineFacet((host) => {
	// The open harness is a registry, which only an object of the host reads.
	contribute(host, reposPlugin.id("agent"), (part) => {
		const harness = part.registry(SessionHarness);

		thingHarness(part, ReadsKind, (things) => {
			const where: WhereOf = async (conversation, context) => {
				const open = harness.value;
				const location = await open?.location(conversationKey(conversation), context);

				return location === undefined
					? {}
					: whereAt(things, location, async () => open?.env(location, context), context);
			};

			return {
				description: READS_DESCRIPTION,
				instructions: READS_INSTRUCTIONS,
				prompt: [readsSection(things, where)],
				tools: readsTools(things, where),
			};
		});
	});
});
