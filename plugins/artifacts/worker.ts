// The plugin on a session's worker: comments in the messages that bring them, the agents' tools on design systems, and
// what the tools of every kind draw with.
import { contribute, defineFacet } from "@earendil-works/pi-roam/v1";
import { thingTools } from "@earendil-works/pi-roam/v1/worker/harness";
import { thingMention } from "@earendil-works/pi-roam/v1/worker/mentions";
import { SystemKind } from "./contract.ts";
import { artifactsPlugin } from "./share/plugin.ts";
import { Studios } from "./share/studio.ts";
import { KindsInWords } from "./share/worker.ts";
import { SYSTEM_DESCRIPTION, SYSTEM_INSTRUCTIONS } from "./src/guide.ts";
import { sentComments } from "./src/sent-comments.ts";
import { studio } from "./src/studio.ts";
import { systemTools } from "./src/system-tools.ts";

export default defineFacet((host) => {
	host.serve(KindsInWords, { compose: (table) => table.map(({ value }) => value) });
	host.serve(Studios, { compose: ([entry]) => entry?.value });

	contribute(host, artifactsPlugin.id("agent"), (self) => {
		const kinds = self.registry(KindsInWords);

		sentComments(self, () => kinds.value);
		self.contribute(Studios, studio);
		thingMention(self, SystemKind);

		thingTools(self, SystemKind, {
			description: SYSTEM_DESCRIPTION,
			instructions: SYSTEM_INSTRUCTIONS,
			tools: systemTools,
		});
	});
});
