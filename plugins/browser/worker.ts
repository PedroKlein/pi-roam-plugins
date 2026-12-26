// The plugin on a session's worker: the browser tools as one switchable set, run where the session works.
import { contribute, defineFacet } from "@earendil-works/pi-roam/v1";
import { WorkerRuntime } from "@earendil-works/pi-roam/v1/worker";
import { MachineUploads } from "@earendil-works/pi-roam/v1/worker/environments";
import { switchedTools, switchesTools } from "@earendil-works/pi-roam/v1/worker/harness";
import { TOOL_SWITCHES, ToolsKind } from "./contract.ts";
import { browserPlugin } from "./plugin.ts";
import { browserTools, TOOLS_DESCRIPTION } from "./src/tools.ts";

export default defineFacet((host, self) => {
	switchesTools(self, ToolsKind, { description: TOOLS_DESCRIPTION, names: TOOL_SWITCHES, seed: "Browser" });

	// The tools read registries, which only an object's `self` can (a facet's setup only contributes).
	contribute(host, browserPlugin.id("tools"), (own) => {
		const uploads = own.registry(MachineUploads);

		switchedTools(
			own,
			ToolsKind,
			browserTools({
				session: own.registry(WorkerRuntime).value.session,
				uploads: async (env, context) => uploads.value.folder(env, context),
			}),
		);
	});
});
