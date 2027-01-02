// The plugin on a session's worker: the agents' tools, and the fixes people chose in the main agent's prompt.
import { contribute, defineFacet, reportError } from "@earendil-works/pi-roam/v1";
import { defineExtension, hook, ToolTask, WorkerRuntime } from "@earendil-works/pi-roam/v1/worker";
import { HarnessPlugins, SessionHarness, thingHarness, thingTools } from "@earendil-works/pi-roam/v1/worker/harness";
import { ReviewKind } from "./contract.ts";
import { findingsPlugin } from "./plugin.ts";
import { findingsSection } from "./src/section.ts";
import { FINDINGS_DESCRIPTION, FINDINGS_INSTRUCTIONS, findingsTools, tellPushed } from "./src/tools.ts";

const PUSHES = /\bgit\b[^;&|\n]*\spush\b/;

export default defineFacet((host) => {
	contribute(host, findingsPlugin.id("agent"), (self) => {
		const harness = self.registry(SessionHarness);

		thingHarness(self, ReviewKind, (reviews, objects) => ({ prompt: [findingsSection(reviews, objects)] }));

		thingTools(self, ReviewKind, {
			description: FINDINGS_DESCRIPTION,
			instructions: FINDINGS_INSTRUCTIONS,
			tools: (objects) => findingsTools(objects, () => harness.value),
		});

		const { session } = self.registry(WorkerRuntime).value;

		const pushes = hook(ToolTask, {
			afterTool: async ({ name, arguments: args }, { isError }, _api, context) => {
				if (name === "bash" && isError !== true && PUSHES.test((args as { command?: string }).command ?? "")) {
					await tellPushed(session, context).catch((error: unknown) => {
						reportError("findings: a push wasn't noticed", error, context);
					});
				}

				return undefined;
			},
		});

		self.contribute(HarnessPlugins, [defineExtension({ name: findingsPlugin.id("pushes"), hooks: [pushes] })]);
	});
});
