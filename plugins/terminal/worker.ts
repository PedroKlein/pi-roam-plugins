// Terminal on a session's worker: what the page asks of the session's machine, the agents' tools, and the watch over
// the terminals that Pi waits for.
import { contribute, defineFacet } from "@earendil-works/pi-roam/v1";
import { defineExtension, WorkerRuntime } from "@earendil-works/pi-roam/v1/worker";
import { HarnessPlugins, SessionHarness, thingHarness } from "@earendil-works/pi-roam/v1/worker/harness";
import { AppsKind } from "./contract.ts";
import { terminalPlugin } from "./plugin.ts";
import { serveRunner } from "./src/runner.ts";
import { APPS_DESCRIPTION, APPS_INSTRUCTIONS, appTools } from "./src/tools.ts";
import { Watch } from "./src/waiting.ts";

export default defineFacet((host) => {
	serveRunner(host);

	contribute(host, terminalPlugin.id("agent"), (self) => {
		const harness = self.registry(SessionHarness);
		const { session } = self.registry(WorkerRuntime).value;

		self.contribute(HarnessPlugins, [defineExtension({ name: terminalPlugin.id("agent"), tasks: [Watch] })]);

		thingHarness(self, AppsKind, (things) => ({
			description: APPS_DESCRIPTION,
			instructions: APPS_INSTRUCTIONS,
			tools: appTools(things, session, () => harness.value),
		}));
	});
});
