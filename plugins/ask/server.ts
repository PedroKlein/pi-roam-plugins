// The plugin on the server: the questions' request type and the tool switch.
import { defineFacet } from "@earendil-works/pi-roam/v1";
import { switchesValue } from "@earendil-works/pi-roam/v1/harness";
import { serveRequestTypes } from "@earendil-works/pi-roam/v1/server";
import { serveToolSwitches } from "@earendil-works/pi-roam/v1/server/harness";
import { Questions, TOOL_SWITCHES, ToolsKind } from "./contract.ts";
import { askPlugin } from "./plugin.ts";
import { serveWhoAnswered } from "./src/who-answered.ts";

const Switches = askPlugin.thingValue(ToolsKind, "switches", switchesValue(TOOL_SWITCHES));

export default defineFacet((host, self) => {
	serveRequestTypes(self, [Questions]);
	serveWhoAnswered(host);
	serveToolSwitches(host, ToolsKind, TOOL_SWITCHES, Switches);
});
