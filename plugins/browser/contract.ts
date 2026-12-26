// The Browser tool switches (one per agent tool, seeded on in Global) and `BrowserView`, a session's browser as its
// pane and its tools share it: who has taken control, and the pane's live view.
import { bool, int, method, nul, obj, Server, SessionId, str, union } from "@earendil-works/pi-roam/v1";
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
	"tab",
	"close",
] as const;

/** The agents' tools (`pedroklein__browser__tools__<switch>`), switchable per place. */
export const ToolsKind = browserPlugin.thing("tools", toolSwitches(TOOL_SWITCHES, "Browser"));

/** The person driving a session's browser by hand, as the reader sees it: their name, and whether it is them. */
export const Driver = obj({ name: str(), you: bool() });

/**
 * A session's browser, for the people and agents present in the session: who drives it by hand (`driver`), the
 * pane's live view (`watch`: the view socket's address, signed in once for the calling sign-in), taking control and
 * handing it back (Use on This device), sizing its window to a pane's shape (`fit`), and, for the agents, waiting
 * until no one drives it (`free`).
 */
// Version 2 added `fit`.
export const BrowserView = browserPlugin.remote("view", {
	version: 2,
	params: { session: SessionId },
	hostAddress: () => Server(),
	admission: obj({}),
	state: { driver: union([nul(), Driver]) },
	methods: {
		watch: method(obj({}), obj({ url: str() })),
		take: method(obj({}), nul()),
		handBack: method(obj({}), nul()),
		free: method(obj({}), nul()),
		fit: method(obj({ width: int({ min: 320, max: 2560 }), height: int({ min: 240, max: 2560 }) }), nul()),
	},
});

/** The view socket's path: below it, the session. */
export const VIEW_PATH = browserPlugin.route("view");
