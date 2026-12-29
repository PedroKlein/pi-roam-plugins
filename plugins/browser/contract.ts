// The Browser switches (one per agent tool, `signout` and `viewers`, seeded on in Global) and `BrowserView`, a conversation's
// browser as its pane and its tools share it: who has taken control, its tabs, what was done in it, and the pane's live view.
import {
	arr,
	bool,
	custom,
	editor,
	int,
	method,
	nul,
	num,
	obj,
	oneOf,
	opt,
	PersonId,
	Server,
	SessionId,
	type Static,
	str,
	union,
} from "@earendil-works/pi-roam/v1";
import { ConversationKey, toolSwitches } from "@earendil-works/pi-roam/v1/harness";
import { messages } from "./messages.ts";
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
	"handoff",
	"hover",
	"select",
	"scroll",
	"upload",
	"logs",
	"requests",
	"signins",
	"close",
] as const;

/** Every switch of the kind: the tools, and the two only people see: signing out when a browser closes, and showing it to Viewers. */
export const SWITCHES = [...TOOL_SWITCHES, "signout", "viewers"] as const;

/** The agents' tools (`pedroklein__browser__tools__<switch>`) `signout` and `viewers`, switchable per place. */
// Versions 2, 3 and 4 have more switches: a page or worker still on an older one waits until it reloads.
export const ToolsKind = browserPlugin.thing("tools", { ...toolSwitches(SWITCHES, "Browser"), version: 4 });

/** The person driving a session's browser by hand, as the reader sees it: their name, and whether it is them. */
export const Driver = obj({ name: str(), you: bool() });

/** Someone who asks the driver for control, as the reader sees them. */
export const Asker = obj({ person: PersonId, name: str(), you: bool() });

/** What the page asks and waits on: `kind` as the browser names it (`confirm`, `prompt`), a prompt's first `value`. */
export const PageDialog = obj({ kind: str(), message: str(), value: str() });

/** A tab of the browser; the active one is the one the tools and the pane show. */
export const TabRow = obj({ tab: str(), title: str(), url: str(), active: bool() });

/** Where something is on the page, in the page's pixels. */
const Box = obj({ x: num(), y: num(), width: num(), height: num() });

const STEP = {
	kind: oneOf("open", "click", "fill", "select", "upload", "press", "tab", "dialog", "close", "error"),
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

/**
 * What a person does with the browser itself, besides using its page. `window` starts it again as a window on the
 * machine it runs on, at the same page and with the same sign-ins, for what a picture of it can't do (passkeys, a
 * certificate to pick, a password manager).
 */
export const Act = obj({
	action: oneOf("open", "back", "forward", "reload", "newTab", "switchTab", "closeTab", "window"),
	url: opt(str({ min: 1, max: 8000 })),
	tab: opt(str({ min: 1, max: 100 })),
});

/** The id of an open `HandOff` request (`RequestId`, which Pi Roam exports as a type only). */
const Asked = str({ max: 200 });

const HandOffInput = obj({ reason: str({ max: 1000 }), conversation: ConversationKey });
const HandOffAnswer = obj({ note: str({ max: 4000 }) });
/** The answer, or `declined` once everyone asked can't do it. */
const HandOffResult = obj({ note: str(), declined: opt(bool()) });

/** What an agent asks a person to do in the browser, and in which conversation. */
export type HandOffInput = Static<typeof HandOffInput>;

/** What the person who did it tells the agent. */
export type HandOffAnswer = Static<typeof HandOffAnswer>;

export type HandOffResult = Static<typeof HandOffResult>;

/** An agent needs a person in the browser: they take control, and handing back with a note answers it. */
export const HandOff = browserPlugin.request("hand-off", {
	version: 1,
	input: HandOffInput,
	answer: HandOffAnswer,
	// Taking control needs Use on This device, which Editors have.
	answeredBy: { atLeast: editor },
	// One person who can't do it doesn't answer for the others.
	resolve: custom<HandOffAnswer, typeof HandOffResult>(({ addressees, responses }) => {
		const answered = responses.find((response) => response.kind === "answer");

		if (answered !== undefined) {
			return answered.answer;
		}

		return responses.length < addressees.length ? undefined : { note: "", declined: true };
	}, HandOffResult),
	raisedBy: "agents",
	workerRaise: true,
	// Pi Roam's own notice carries no answer: the plugin's waiting task delivers the note instead.
	notice: false,
	title: messages.message("pane"),
	describe: ({ reason }) => reason,
});

/** A site whose sign-ins may be copied: a host name, as `vault.example.com`. */
const Site = str({ min: 1, max: 253, pattern: "^[A-Za-z0-9.-]+$" });

const SignInsInput = obj({ sites: arr(Site, { min: 1, max: 10 }), conversation: ConversationKey });

/** The sites an agent asks to copy the sign-ins of, and for which conversation's browser. */
export type SignInsInput = Static<typeof SignInsInput>;

/**
 * May the agent's browser have your sign-ins for these sites, copied from the browser you use? Only This device's owner
 * is asked: the copy reads their browser.
 */
export const CopySignIns = browserPlugin.request("copy-sign-ins", {
	version: 1,
	input: SignInsInput,
	answer: obj({ allow: bool() }),
	answeredBy: { atLeast: editor },
	raisedBy: "agents",
	workerRaise: true,
	// The plugin's task copies on a yes and tells the agent itself.
	notice: false,
	title: messages.message("copySignIns"),
	describe: ({ sites }) => `Copy your sign-ins for ${sites.join(", ")} from your browser into the agent's browser?`,
	waiting: "Waiting for a person to allow copying sign-ins",
});

export const HandedBack = obj({ status: oneOf("resolved", "declined", "expired"), note: str() });

/** How a hand-off ended, as its entry in the conversation draws it. */
export type HandedBack = Static<typeof HandedBack>;

export const HandedBackEntry = browserPlugin.entry<HandedBack>("handed-back");

/**
 * The browser of a session's conversation (its main one or a subagent's), for the people and agents present in it. Its state: who drives it by hand (`driver`), who asks
 * them for control (`askers`),
 * its `tabs`, its window's `size`, the last `steps` taken in it, the `dialog` its page waits on, the open `HandOff`
 * (`asked`) and, once it closed, how (`closed`). `watch` answers the view socket's address, signed in once for the calling sign-in, or none to
 * a Viewer it is hidden from. A person with Use
 * on This device takes control and hands it back, asks the one who has it (`askControl`), who gives it or not (`answerAsker`), moves the browser while they drive it (`act`; anyone may open a page
 * when none runs), sizes its window and answers its dialogs. The agents wait until no one drives it (`free`, which
 * tells the window's size and the sign-ins to start with too), tell what they did (`did`) and which `HandOff` is open (`asks`),
 * and copy the sign-ins the device's `owner` allowed in `request` (`copySignIns`, the agents' task only).
 */
// Version 2 added `fit`, version 3 `dialog`; version 4 has the tabs, the steps and a size of the window's own, not `fit`; version
// 5 `asked`; version 6 more kinds of steps; version 7 has a browser per conversation, and `free` tells the sign-ins; version 8 has `askers`, and
// `watch` may answer no address; version 9's `free` tells the browser app too; version 10 `act`s `window`; version 11
// has `copySignIns`; version 12 tells the `owner`, and copies for a `request` they allowed.
export const BrowserView = browserPlugin.remote("view", {
	version: 12,
	params: { session: SessionId, conversation: ConversationKey },
	hostAddress: () => Server(),
	admission: obj({}),
	state: {
		driver: union([nul(), Driver]),
		askers: arr(Asker),
		tabs: arr(TabRow),
		size: oneOf(...SIZE_NAMES),
		steps: arr(Step),
		dialog: union([nul(), PageDialog]),
		closed: union([nul(), ClosedBrowser]),
		asked: union([nul(), Asked]),
	},
	methods: {
		watch: method(obj({}), obj({ url: union([str(), nul()]) })),
		take: method(obj({ asked: opt(Asked) }), nul()),
		handBack: method(obj({}), nul()),
		askControl: method(obj({}), nul()),
		answerAsker: method(obj({ person: PersonId, give: bool() }), nul()),
		act: method(Act, nul()),
		resize: method(obj({ size: oneOf(...SIZE_NAMES) }), nul()),
		answerDialog: method(obj({ accept: bool(), text: opt(str({ max: 10_000 })) }), nul()),
		free: method(
			obj({}),
			obj({
				size: oneOf(...SIZE_NAMES),
				signIns: obj({ name: str(), keep: bool() }),
				app: union([str(), nul()]),
			}),
		),
		did: method(StepInput, nul()),
		asks: method(obj({ request: union([nul(), Asked]) }), nul()),
		owner: method(obj({}), obj({ person: PersonId })),
		copySignIns: method(
			obj({ request: Asked, sites: arr(Site, { min: 1, max: 10 }) }),
			obj({ copied: int(), from: str() }),
		),
	},
});

/**
 * Opens a page in a conversation's browser for the person who asks, who then has control, as when a site needs them to
 * sign in. Other plugins declare the same: they can't follow `BrowserView`, which changes with the pane.
 */
export const PageOpener = browserPlugin.remote("page-opener", {
	version: 1,
	params: { session: SessionId, conversation: ConversationKey },
	hostAddress: () => Server(),
	admission: obj({}),
	state: {},
	methods: { open: method(obj({ url: str({ min: 1, max: 8000 }) }), nul()) },
});

/** A browser app installed on This device: its name, and the program agent-browser starts. */
export const InstalledApp = obj({ name: str(), path: str() });

/**
 * The browser app the agents' browsers run, for the owners: `null` for agent-browser's own Chrome for Testing, else the
 * `path` of one of the `installed` apps. A browser that runs keeps its app until it closes.
 */
export const BrowserApp = browserPlugin.remote("app", {
	version: 1,
	params: {},
	hostAddress: () => Server(),
	admission: obj({}),
	state: { chosen: union([str(), nul()]), installed: arr(InstalledApp) },
	methods: { choose: method(obj({ path: union([str({ min: 1, max: 1000 }), nul()]) }), nul()) },
});

/** The view socket's path: below it, the session and the conversation. */
export const VIEW_PATH = browserPlugin.route("view");
