// The plugin on a session's worker: comments in the messages that bring them.
import { contribute, defineFacet } from "@earendil-works/pi-roam/v1";
import { artifactsPlugin } from "./share/plugin.ts";
import { KindsInWords } from "./share/worker.ts";
import { sentComments } from "./src/sent-comments.ts";

export default defineFacet((host) => {
	host.serve(KindsInWords, { compose: (table) => table.map(({ value }) => value) });

	contribute(host, artifactsPlugin.id("agent"), (self) => {
		const kinds = self.registry(KindsInWords);

		sentComments(self, () => kinds.value);
	});
});
