// The Browser tool switches (one per agent tool, seeded on in Global) and `BrowserView`, a session's browser as its
// pane and its tools share it: who has taken control, its tabs, what was done in it, and the pane's live view.
import {
	arr,
	bool,
	int,
	method,
	nul,
	num,
	obj,
	oneOf,
	opt,
	Server,
	SessionId,
	str,
	union,
} from "@earendil-works/pi-roam/v1";
import { toolSwitches } from "@earendil-works/pi-roam/v1/harness";
import { browserPlugin } from "./plugin.ts";
import { SIZE_NAMES } from "./src/sizes.ts";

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
	"dialog",
	"close",
] as const;

/** The agents' tools (`pedroklein__browser__tools__<switch>`), switchable per place. */
export const ToolsKind = browserPlugin.thing("tools", toolSwitches(TOOL_SWITCHES, "Browser"));

/** The person driving a session's browser by hand, as the reader sees it: their name, and whether it is them. */
export const Driver = obj({ name: str(), you: bool() });

/** What the page asks and waits on: `kind` as the browser names it (`confirm`, `prompt`), a prompt's first `value`. */
export const PageDialog = obj({ kind: str(), message: str(), value: str() });

/** A tab of the browser; the active one is the one the tools and the pane show. */
export const TabRow = obj({ tab: str(), title: str(), url: str(), active: bool() });

/** Where something is on the page, in the page's pixels. */
const Box = obj({ x: num(), y: num(), width: num(), height: num() });

const STEP = {
	kind: oneOf("open", "click", "fill", "press", "tab", "dialog", "close", "error"),
	label: str({ max: 200 }),
	url: opt(str()),
	box: opt(Box),
};

/** Something done in the browser, or an error of its page: `label` names what it was done to, never what was typed. */
export const StepInput = obj(STEP);

/** A step taken, numbered, with its time. */
export const Step = obj({ ...STEP, id: int(), at: num() });

/** The browser that closed: when, whether an agent closed it, and the page it showed last. */
export const ClosedBrowser = obj({ at: num(), byAgent: bool(), title: str(), url: str() });

/** What a person does with the browser itself, besides using its page. */
export const Act = obj({
	action: oneOf("open", "back", "forward", "reload", "newTab", "switchTab", "closeTab"),
	url: opt(str({ min: 1, max: 8000 })),
	tab: opt(str({ min: 1, max: 100 })),
});

/**
 * A session's browser, for the people and agents present in the session. Its state: who drives it by hand (`driver`),
 * its `tabs`, its window's `size`, the last `steps` taken in it, the `dialog` its page waits on and, once it closed,
 * how (`closed`). `watch` answers the view socket's address, signed in once for the calling sign-in. A person with Use
 * on This device takes control and hands it back, moves the browser while they drive it (`act`; anyone may open a page
 * when none runs), sizes its window and answers its dialogs. The agents wait until no one drives it (`free`, which
 * tells the window's size too) and tell what they did (`did`).
 */
// Version 2 added `fit`, version 3 `dialog`; version 4 has the tabs, the steps and a size of the window's own, not `fit`.
export const BrowserView = browserPlugin.remote("view", {
	version: 4,
	params: { session: SessionId },
	hostAddress: () => Server(),
	admission: obj({}),
	state: {
		driver: union([nul(), Driver]),
		tabs: arr(TabRow),
		size: oneOf(...SIZE_NAMES),
		steps: arr(Step),
		dialog: union([nul(), PageDialog]),
		closed: union([nul(), ClosedBrowser]),
	},
	methods: {
		watch: method(obj({}), obj({ url: str() })),
		take: method(obj({}), nul()),
		handBack: method(obj({}), nul()),
		act: method(Act, nul()),
		resize: method(obj({ size: oneOf(...SIZE_NAMES) }), nul()),
		answerDialog: method(obj({ accept: bool(), text: opt(str({ max: 10_000 })) }), nul()),
		free: method(obj({}), obj({ size: oneOf(...SIZE_NAMES) })),
		did: method(StepInput, nul()),
	},
});

/** The view socket's path: below it, the session. */
export const VIEW_PATH = browserPlugin.route("view");
