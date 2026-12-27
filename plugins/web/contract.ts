// What the facets share: a place's search settings, a session's sources, and the requests that ask a person when a
// page or a search needs one.
import {
	admin,
	arr,
	bool,
	defineSummary,
	EpochMs,
	editor,
	int,
	lit,
	method,
	nul,
	obj,
	oneOf,
	opt,
	participant,
	Server,
	SessionId,
	type Static,
	str,
	ThingId,
	union,
	viewer,
	WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { ConversationKey } from "@earendil-works/pi-roam/v1/harness";
import { messages } from "./messages.ts";
import { webPlugin } from "./plugin.ts";
import { Provider, ProviderId } from "./src/providers.ts";

const Reading = obj({
	/** Offer Browser for a page that blocks reading or needs a sign-in. */
	offerBrowser: bool(),
	/** Read pages of this machine and its network. */
	privateAddresses: bool(),
});

/** How pages are read. */
export type Reading = Static<typeof Reading>;

export const Settings = obj({ providers: arr(Provider), reading: Reading });

/** A place's settings: its providers, tried from the first, and how pages are read. */
export type Settings = Static<typeof Settings>;

export const SettingsFile = obj({
	/** `""`: the settings are in Roam alone. */
	path: str(),
	/** Why it can't be used now; `""`: it can. */
	problem: str(),
	/** Providers it names that this version doesn't have. */
	unknown: arr(str()),
});

/** The file the settings are kept in. */
export type SettingsFile = Static<typeof SettingsFile>;

export const Usage = arr(
	obj({
		provider: ProviderId,
		/** Such as `2026-12`. */
		month: str(),
		searches: int(),
		/** In thousandths of a dollar, before the free credit. */
		cost: int(),
	}),
);

/** What was searched, by month and provider. */
export type Usage = Static<typeof Usage>;

export const Recent = oneOf("day", "week", "month", "year");

/** How far back a search goes. */
export type Recent = Static<typeof Recent>;

export const Result = obj({ title: str(), url: str(), snippet: str(), date: opt(str()) });

/** One result of a search. */
export type Result = Static<typeof Result>;

const WhyFailed = oneOf("key", "limit", "no-json", "no-answer");

const Failed = obj({ provider: ProviderId, why: WhyFailed });

/**
 * A provider that didn't answer: it refused the key, is over its limit, gives no JSON (SearXNG's setting), or didn't
 * answer.
 */
export type Failed = Static<typeof Failed>;

const Searched = union([
	obj({ kind: lit("found"), provider: ProviderId, results: arr(Result), failed: arr(Failed) }),
	/** No provider answered; `failed` is empty when none can be used. */
	obj({ kind: lit("stopped"), failed: arr(Failed) }),
]);

export const WhyUnread = oneOf("sign-in", "blocked", "gone", "private", "not-text", "empty", "no-answer", "dropped");

/** Why a page has no text for an agent. */
export type WhyUnread = Static<typeof WhyUnread>;

const PageRead = union([
	obj({
		kind: lit("read"),
		url: str(),
		title: str(),
		date: opt(str()),
		text: str(),
		/** Where the rest starts, when there is more. */
		next: opt(int()),
	}),
	obj({
		kind: lit("unread"),
		url: str(),
		why: WhyUnread,
		/** A person could open it in the Browser, and this place wants them asked. */
		offer: bool(),
	}),
]);

/** What came of reading one page. */
export type PageRead = Static<typeof PageRead>;

const Tried = union([
	obj({ kind: lit("works"), results: int(), ms: int() }),
	obj({ kind: lit("failed"), why: union([lit("no-key"), WhyFailed]) }),
]);

/** What came of trying a provider. */
export type Tried = Static<typeof Tried>;

const WebSummary = defineSummary({
	version: 1,
	schema: obj({ providers: arr(ProviderId), file: str() }),
	fields: ["file"],
});

const Which = obj({ provider: ProviderId });

/** Web search and page reading for a place and everything below it. A nearer one replaces it whole. */
export const WebKind = webPlugin.thing("web", {
	version: 1,
	make: { atLeast: { people: editor, agents: admin } },
	placeAtLeast: { people: editor, agents: admin },
	override: true,
	summary: WebSummary,
	state: {
		settings: Settings,
		/** The providers whose key is saved here. */
		keys: arr(ProviderId),
		file: SettingsFile,
		usage: Usage,
	},
	methods: {
		addProvider: method(obj({ provider: ProviderId })),
		/** Replaces the settings of the provider that `provider.use` names. */
		setProvider: method(obj({ provider: Provider })),
		/** Puts a provider at `to`, counted from 0. */
		moveProvider: method(obj({ provider: ProviderId, to: int({ min: 0 }) })),
		/** Removes a provider, and its key. */
		removeProvider: method(Which),
		setReading: method(obj({ reading: Reading })),
		setKey: method(obj({ provider: ProviderId, key: str({ min: 1, max: 1000 }) })),
		/** Makes a real search. */
		tryProvider: method(Which, Tried),
		/** Keeps the settings in the file at `path`: what it holds, or a new one with the settings as they are. */
		keepIn: method(obj({ path: str({ max: 1000 }) })),
		search: method(
			obj({
				query: str({ min: 1, max: 500 }),
				recent: opt(Recent),
				sites: opt(arr(str({ min: 1, max: 200, pattern: "^[\\w.-]+(/\\S*)?$" }), { max: 10 })),
			}),
			Searched,
		),
		read: method(
			obj({ url: str({ min: 1, max: 4000 }), from: opt(int({ min: 0 })), max: int({ min: 1, max: 50_000 }) }),
			PageRead,
		),
	},
	ticks: {
		see: { label: messages.message("tickSee"), gives: ["settings", "keys", "file", "usage"], atLeast: viewer },
		use: { label: messages.message("tickUse"), for: "agents", gives: ["see", "search", "read"], atLeast: viewer },
		edit: {
			label: messages.message("tickEdit"),
			for: "people",
			gives: [
				"see",
				"addProvider",
				"setProvider",
				"moveProvider",
				"removeProvider",
				"setReading",
				"setKey",
				"tryProvider",
			],
			atLeast: editor,
		},
		keep: { label: messages.message("tickFile"), for: "people", gives: ["edit", "keepIn"], atLeast: admin },
	},
	input: obj({ settings: opt(Settings) }),
	seed: { name: "Web", input: {} },
});

/** The Web things of the places below one. */
export const WebsBelow = webPlugin.selection("below", {
	kinds: [WebKind],
	depth: "below",
	sort: [{ by: "name", dir: "asc" }],
});

export const Quote = obj({
	text: str(),
	/** The heading it stands under; `""` for none. */
	under: str(),
});

const Source = obj({
	/** Its page, or what a person asked to search for. */
	id: str(),
	url: str(),
	title: str(),
	date: opt(str()),
	/** Its number in the answers, once an agent cited it. */
	number: opt(int()),
	/** The passages the answers rest on. */
	quotes: arr(Quote),
	/** How its text starts, once read. */
	opening: opt(str()),
	readAt: opt(EpochMs),
	/** A person added it, or asked for it to be read, and no agent has yet. */
	asked: opt(oneOf("added", "wanted")),
	/** A person doesn't want it used. */
	dropped: bool(),
});

/** A page an agent found or read, or something a person wants it to. */
export type Source = Static<typeof Source>;

const Id = { id: str({ min: 1, max: 4000 }) };
const SourceId = obj(Id);

/** The sources of a session, for everyone in it. A person who may send in it adds, drops and asks for them. */
export const Sources = webPlugin.remote("sources", {
	version: 1,
	params: { session: SessionId },
	hostAddress: () => Server(),
	admission: obj({}),
	state: {
		sources: arr(Source),
		/** The reader may change them. */
		canChange: bool(),
	},
	methods: {
		/** Adds a page, or words to search for; agents get it with the next message. */
		add: method(obj({ text: str({ min: 1, max: 2000 }) }), nul()),
		/** Takes back something added. */
		remove: method(SourceId, nul()),
		/** Asks for a page that was found to be read, with the next message. */
		want: method(SourceId, nul()),
		drop: method(obj({ ...Id, dropped: bool() }), nul()),
		/** Agents only: numbers the page at `url` for the passage `quote` in it, word for word. */
		cite: method(
			obj({ url: str({ min: 1, max: 4000 }), quote: str({ min: 1, max: 2000 }) }),
			obj({ number: int(), url: str() }),
		),
	},
});

export const FoundPage = obj({ title: str(), url: str() });

/** A page behind a line of the chat. */
export type FoundPage = Static<typeof FoundPage>;

/** The pages a search found, or a call read: more than Pi Roam keeps with the call itself. Empty where none are kept. */
export const FoundPages = webPlugin.remote("found-pages", {
	version: 1,
	params: { session: SessionId, call: str({ min: 1, max: 100 }) },
	hostAddress: () => Server(),
	admission: obj({}),
	state: { pages: arr(FoundPage) },
	methods: {
		/** Agents only. */
		keep: method(obj({ pages: arr(FoundPage, { max: 100 }) }), nul()),
	},
});

/** What the chat's line about a reading tells. */
export interface ReadingLine {
	readonly read: number;
	readonly sites: readonly string[];
	readonly moreSites: number;
	readonly unread: number;
	readonly notRead: readonly { readonly address: string; readonly why: WhyUnread }[];
	/** The `call` of its `FoundPages`. */
	readonly pages?: string;
}

const PageInput = obj({
	url: str(),
	why: oneOf("sign-in", "blocked"),
	/** What the agent wants there. */
	purpose: str({ max: 300 }),
	conversation: ConversationKey,
});

/** A page an agent can't read by itself. */
export type PageInput = Static<typeof PageInput>;

const PageAnswer = obj({ choice: oneOf("browser", "without") });

/** `browser`: the person opened the page in the Browser. */
export type PageAnswer = Static<typeof PageAnswer>;

const shared = {
	version: 1,
	answeredBy: { atLeast: participant },
	raisedBy: "agents",
	workerRaise: true,
	// The plugin's waiting task tells the agent what to do next, which Pi Roam's own notice can't.
	notice: false,
} as const;

/** Will a person open this page in the Browser? */
export const PageRequest = webPlugin.request("page", {
	...shared,
	input: PageInput,
	answer: PageAnswer,
	title: messages.message("web"),
	describe: ({ url }: PageInput) => url,
});

const StoppedInput = obj({
	failed: arr(Failed),
	/** The Web thing whose providers failed. */
	web: ThingId,
	workspace: WorkspaceId,
});

/** A search that no provider answered. */
export type StoppedInput = Static<typeof StoppedInput>;

const StoppedAnswer = obj({ choice: oneOf("again", "without") });

/** `again`: searching should work now. */
export type StoppedAnswer = Static<typeof StoppedAnswer>;

const STOPPED = "Web search stopped";

/** No provider answers: will a person see to it? */
export const StoppedRequest = webPlugin.request("stopped", {
	...shared,
	input: StoppedInput,
	answer: StoppedAnswer,
	title: messages.message("web"),
	describe: () => STOPPED,
});

const Settled = oneOf("browser", "again", "without");

export const SettledData = obj({ choice: Settled, url: opt(str()) });

/** How a person settled one of the requests. */
export type SettledData = Static<typeof SettledData>;

export const SettledEntry = webPlugin.entry<SettledData>("settled");
