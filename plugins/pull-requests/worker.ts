// The plugin on a session's worker: notices when an agent's command opened a pull request.
import { contribute, defineFacet, reportError } from "@earendil-works/pi-roam/v1";
import { defineExtension, hook, ToolTask, WorkerRuntime } from "@earendil-works/pi-roam/v1/worker";
import { HarnessPlugins } from "@earendil-works/pi-roam/v1/worker/harness";
import { Opened } from "./contract.ts";
import { pullRequestsPlugin } from "./plugin.ts";
import { openedBy } from "./src/opened.ts";

export default defineFacet((host) => {
	contribute(host, pullRequestsPlugin.id("notices"), (self) => {
		const { session } = self.registry(WorkerRuntime).value;
		const server = self.get(Opened, { session });

		const notices = hook(ToolTask, {
			afterTool: async ({ name, arguments: args }, result, _api, context) => {
				const url = name === "bash" ? openedBy(args, result.output) : undefined;

				if (url !== undefined) {
					await server.opened({ url }, context).catch((error: unknown) => {
						reportError("pull-requests: a new pull request wasn't noticed", error, context);
					});
				}

				return undefined;
			},
		});

		self.contribute(HarnessPlugins, [defineExtension({ name: pullRequestsPlugin.id("notices"), hooks: [notices] })]);
	});
});
