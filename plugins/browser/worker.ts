// The plugin on a session's worker: the browser tools as one switchable set, run where the session works.
import { contribute, defineFacet } from "@earendil-works/pi-roam/v1";
import { defineExtension, WorkerRuntime } from "@earendil-works/pi-roam/v1/worker";
import { MachineUploads } from "@earendil-works/pi-roam/v1/worker/environments";
import { HarnessPlugins, switchedTools, switchesTools } from "@earendil-works/pi-roam/v1/worker/harness";
import { TOOL_SWITCHES, ToolsKind } from "./contract.ts";
import { browserPlugin } from "./plugin.ts";
import { Copying } from "./src/copying.ts";
import { browserTools, TOOLS_DESCRIPTION, TOOLS_INSTRUCTIONS } from "./src/tools.ts";
import { Waiting } from "./src/waiting.ts";

export default defineFacet((host, self) => {
	switchesTools(self, ToolsKind, {
		description: TOOLS_DESCRIPTION,
		instructions: TOOLS_INSTRUCTIONS,
		names: TOOL_SWITCHES,
		seed: "Browser",
	});

	contribute(host, browserPlugin.id("tasks"), (part) => {
		part.contribute(HarnessPlugins, [
			defineExtension({ name: browserPlugin.id("agent"), tasks: [Waiting, Copying] }),
		]);
	});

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
