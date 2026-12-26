// The Browser tool switches: one per agent tool, seeded on in Global.
import { toolSwitches } from "@earendil-works/pi-roam/v1/harness";
import { browserPlugin } from "./plugin.ts";

/** The agents' tools, one switch each: the last part of each tool's name. */
export const TOOL_SWITCHES = [
	"open",
	"snapshot",
	"click",
	"fill",
	"press",
	"wait",
	"read",
	"screenshot",
	"close",
] as const;

/** The agents' tools (`pedroklein__browser__tools__<switch>`), switchable per place. */
export const ToolsKind = browserPlugin.thing("tools", toolSwitches(TOOL_SWITCHES, "Browser"));
