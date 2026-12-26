// The plugin on a session's worker: the agents' tool, the task that brings the answers back, and the private Explain.
import { contribute, defineFacet } from "@earendil-works/pi-roam/v1";
import { defineExtension } from "@earendil-works/pi-roam/v1/worker";
import { HarnessPlugins, switchedTools, switchesTools } from "@earendil-works/pi-roam/v1/worker/harness";
import { TOOL_SWITCHES, ToolsKind } from "./contract.ts";
import { askPlugin } from "./plugin.ts";
import { ASK_DESCRIPTION, askTool } from "./src/ask-tool.ts";
import { Explaining, serveExplain } from "./src/explaining.ts";
import { Waiting } from "./src/waiting.ts";

export default defineFacet((host, self) => {
	contribute(host, askPlugin.id("tasks"), (part) => {
		part.contribute(HarnessPlugins, [defineExtension({ name: askPlugin.id("agent"), tasks: [Waiting, Explaining] })]);
	});

	switchedTools(self, ToolsKind, [askTool]);
	switchesTools(self, ToolsKind, { description: ASK_DESCRIPTION, names: TOOL_SWITCHES, seed: "Ask" });
	serveExplain(host);
});
