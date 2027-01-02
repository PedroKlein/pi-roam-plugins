// What the facets share: the apps of a place, what a session's worker does with its terminals, and the entry that says
// how an app went.
import {
	admin,
	arr,
	bool,
	EpochMs,
	editor,
	int,
	method,
	nul,
	obj,
	oneOf,
	opt,
	Server,
	Session,
	SessionId,
	type Static,
	str,
	union,
	viewer,
	whileFollowed,
} from "@earendil-works/pi-roam/v1";
import { Location } from "@earendil-works/pi-roam/v1/harness";
import { TerminalId } from "@earendil-works/pi-roam/v1/terminals";
import { messages } from "./messages.ts";
import { terminalPlugin } from "./plugin.ts";
import { TerminalName } from "./src/roam-terminals.ts";

const AppId = str({ min: 1, max: 100 });

const Command = str({ min: 1, max: 2000, pattern: "^[^\\n\\r]+$" });

/** A regular expression that a line of the output matches. */
const Pattern = str({ min: 1, max: 300 });

/** A repo as `host/owner/repo`. */
export const RepoIdentity = str({ min: 1, max: 300 });

export const App = obj({
	id: AppId,
	/** Also its terminals' name, which is how a running one is found again. */
	name: TerminalName,
	command: Command,
	/** The repo it always opens in; where Pi works without. */
	repo: opt(RepoIdentity),
	shows: oneOf("window", "beside"),
	key: opt(str({ min: 1, max: 60 })),
	/** Pi goes on when it ends. */
	tells: bool(),
	/** And already when it prints this. */
	pattern: opt(Pattern),
	/** Agents may start it. */
	agents: bool(),
});

/** A saved command that opens in a terminal. */
export type App = Static<typeof App>;

/** The apps of a place and everything below it. */
export const AppsKind = terminalPlugin.thing("apps", {
	version: 1,
	make: { atLeast: { people: editor, agents: admin } },
	placeAtLeast: { people: editor, agents: admin },
	state: { apps: arr(App) },
	methods: {
		/** Adds the app, or replaces the one with its id. */
		save: method(obj({ app: App })),
		remove: method(obj({ id: AppId })),
	},
	ticks: {
		read: { label: messages.message("tickRead"), gives: ["apps"], atLeast: viewer },
		// A person runs what is saved here with one key, so no agent writes it.
		edit: {
			label: messages.message("tickEdit"),
			for: "people",
			gives: ["read", "save", "remove"],
			atLeast: editor,
		},
	},
	/** `starters`: with the apps that come with the plugin. `first`: with this one. */
	input: obj({ starters: opt(bool()), first: opt(App) }),
	seed: { name: "Terminal apps", input: { starters: true } },
});

const Checkout = obj({
	folder: str(),
	/** The repo's own name, or the folder's when it is in none. */
	name: str(),
	branch: opt(str()),
	changed: int({ min: 0 }),
	/** The repo's main folder, not another worktree. */
	usual: bool(),
});

/** A folder to open in, as people know it. */
export type Checkout = Static<typeof Checkout>;

/** Where a terminal is: the repo's name and branch, or the folder's name. */
const Place = obj({ name: str(), branch: opt(str()) });

export type Place = Static<typeof Place>;

const RepoHere = obj({ repo: RepoIdentity, checkout: union([Checkout, nul()]) });

const Checkouts = obj({
	/** Where Pi works, with the repo's other worktrees. */
	here: opt(Checkout),
	more: arr(Checkout),
	/** The workstream's other repos; without a checkout, one that isn't on this machine. */
	repos: arr(RepoHere),
	/** All repos of the workstream; `null` without Places. */
	workstream: union([arr(RepoIdentity), nul()]),
});

/** Where a session's apps can open. */
export type Checkouts = Static<typeof Checkouts>;

const Wait = obj({ id: str(), terminal: TerminalId, name: TerminalName, since: EpochMs, pattern: opt(Pattern) });

/** A terminal Pi goes on after. */
export type Wait = Static<typeof Wait>;

/**
 * What the session's worker does with its terminals, on the machine Pi works on. Whoever types into a terminal there
 * can do what Pi can, so that takes the tick of an Editor.
 */
export const Runner = terminalPlugin.remote("runner", {
	version: 2,
	params: { session: SessionId },
	hostAddress: ({ session }) => Session({ session }),
	admission: obj({}),
	state: { waits: whileFollowed(arr(Wait)) },
	methods: {
		place: method(obj({ terminal: TerminalId }), Place),
		/** The last lines a terminal shows. */
		tail: method(obj({ terminal: TerminalId, lines: int({ min: 1, max: 100 }) }), str()),
		checkouts: method(obj({}), Checkouts),
		/** Where `repo` is on that machine; `null` when it isn't there. */
		folderOf: method(obj({ repo: RepoIdentity }), union([Location, nul()])),
		/** Those of `programs` that aren't installed there. */
		missing: method(obj({ programs: arr(str({ max: 200 }), { max: 200 }) }), arr(str())),
		/** Types `command` into a new terminal, which ends with it; with `wait`, Pi goes on then. */
		run: method(obj({ terminal: TerminalId, command: Command, wait: opt(obj({ pattern: opt(Pattern) })) })),
		stopWaiting: method(obj({ id: str() })),
	},
	ticks: {
		read: { gives: ["waits", "place", "tail"] },
		send: { gives: ["stopWaiting"] },
		configure: { gives: ["checkouts", "folderOf", "missing", "run"] },
	},
});

/** The repos of the workstream around a session, as Places knows them; `null` without Places. */
export const WorkstreamOf = terminalPlugin.remote("workstream", {
	version: 1,
	params: { session: SessionId },
	hostAddress: () => Server(),
	admission: obj({}),
	state: {},
	methods: { repos: method(obj({}), union([arr(RepoIdentity), nul()])) },
});

/** How a terminal that Pi waited for came out. */
export type Went = Readonly<{
	terminal: TerminalId;
	name: string;
	/** What it printed when only that was waited for, else how it ended. */
	how: Readonly<{ printed: string }> | Readonly<{ exitCode: number | null }> | Readonly<{ closed: true }>;
	tookMs: number;
	lines: string;
}>;

/** What Pi was waiting for has happened. */
export const WentEntry = terminalPlugin.entry<Went>("went");
