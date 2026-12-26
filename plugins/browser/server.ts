// The plugin on the server: the tool switches' stored value.
import { defineFacet } from "@earendil-works/pi-roam/v1";
import { switchesValue } from "@earendil-works/pi-roam/v1/harness";
import { serveToolSwitches } from "@earendil-works/pi-roam/v1/server/harness";
import { TOOL_SWITCHES, ToolsKind } from "./contract.ts";
import { browserPlugin } from "./plugin.ts";

const ToolSwitches = browserPlugin.thingValue(ToolsKind, "switches", { ...switchesValue(TOOL_SWITCHES), version: 1 });

export default defineFacet((host) => {
	serveToolSwitches(host, ToolsKind, TOOL_SWITCHES, ToolSwitches);
});
