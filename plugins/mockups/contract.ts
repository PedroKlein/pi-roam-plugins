// What the facets share: a mockup with its screens, notes, comments and picks, who has it open, and what moves on it.
import {
	arr,
	bool,
	described,
	EpochMs,
	editor,
	type IdOf,
	int,
	lit,
	method,
	nul,
	num,
	obj,
	oneOf,
	opt,
	PersonId,
	participant,
	type RequestId,
	Server,
	type Static,
	str,
	union,
	viewer,
	WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { defineMentionType } from "@earendil-works/pi-roam/v1/mentions";
import { messages } from "./messages.ts";
import { mockupsPlugin } from "./plugin.ts";

/** The most characters a screen's HTML holds. */
const HTML_MAX = 400_000;

/** The widest or tallest a screen may be, in its own pixels. */
const SIDE_MAX = 4000;

/** The most comments a mockup holds. */
export const COMMENTS_MAX = 500;

export const Title = str({ min: 1, max: 120 });
export const Words = str({ min: 1, max: 4000 });
export const RowId = str({ min: 1, max: 60 });
export const Place = num({ min: -1_000_000, max: 1_000_000 });
const Side = int({ min: 40, max: SIDE_MAX });

export const ScreenId = str({ min: 1, max: 60, pattern: "^[a-z0-9]+(-[a-z0-9]+)*$" });

/** `plain` for any screen; `roam` for one drawn with Pi Roam's own parts, on one of Pi Roam's own pages. */
export const Look = oneOf("plain", "roam");

export const Author = obj({ key: str(), name: str(), agent: bool() });

/** Who wrote something, with the name they had then; `key` is the same wherever they are. */
export type Author = Static<typeof Author>;

export const Page = obj({ id: RowId, title: Title });

/** A page of a mockup. */
export type Page = Static<typeof Page>;

export const Screen = obj({
	id: ScreenId,
	page: RowId,
	section: Title,
	title: Title,
	option: opt(str({ min: 1, max: 3 })),
	width: Side,
	height: Side,
	look: Look,
	version: int({ min: 1 }),
	round: int({ min: 1 }),
	madeRound: int({ min: 1 }),
	earlier: opt(int({ min: 1 })),
	place: num(),
	faults: arr(str({ max: 300 }), { max: 20 }),
});

/**
 * A screen without its HTML: `option` is its letter where a section shows ways to choose from, `round` the round that
 * drew this version, `madeRound` the one that made the screen, `earlier` the version people saw before this round, and
 * `faults` what a page found wrong when it drew this version.
 */
export type Screen = Static<typeof Screen>;

export const Part = obj({ name: str({ max: 120 }), path: str({ max: 1000 }), text: str({ max: 200 }) });

/** A part of a screen, as a page finds it again: by the name its HTML gives it, or else by its place and text. */
export type Part = Static<typeof Part>;

export const Spot = obj({ x: num({ min: 0, max: 1 }), y: num({ min: 0, max: 1 }) });

export const Said = obj({ by: Author, text: Words, at: EpochMs });

/** One thing somebody said in a thread. */
export type Said = Static<typeof Said>;

/** How much a thread holds: past this, people start a new comment. */
export const THREAD_MAX = 200;

export const Comment = obj({
	id: RowId,
	screen: ScreenId,
	part: Part,
	spot: Spot,
	said: arr(Said, { min: 1, max: THREAD_MAX }),
	resolved: bool(),
	heard: bool(),
});

/**
 * What people and Pi say about a part of a screen: `spot` is where the part was (a share of the screen's width and
 * height), for when it is gone, and `heard` says that everything people said was sent to Pi.
 */
export type Comment = Static<typeof Comment>;

export const Ask = obj({ person: PersonId, name: str(), key: str(), request: str<RequestId>() });

/** Someone a thread waits for, with the question in their Inbox; `key` is theirs as an `Author`. */
export type Ask = Static<typeof Ask>;

export const Line = obj({
	id: RowId,
	screen: ScreenId,
	part: Part,
	spot: Spot,
	first: Said,
	last: Said,
	count: int({ min: 1 }),
	wrote: arr(obj({ by: Author, at: EpochMs })),
	asks: arr(Ask),
	resolved: bool(),
	heard: bool(),
});

/**
 * A comment without its whole thread, which can be long: how it starts and ends (both cut short), how much there is,
 * and when each person first wrote in it.
 */
export type Line = Static<typeof Line>;

/** `before`: where in the thread to stop, for what is earlier than what one has; its end otherwise. */
const Tail = obj({ comment: RowId, last: int({ min: 1, max: THREAD_MAX }), before: opt(int({ min: 1 })) });

export const Thread = obj({ first: Said, earlier: int(), last: arr(Said) });

/** A thread as it is read: its first words, how many are left out after them, and the newest. */
export type Thread = Static<typeof Thread>;

export const Sent = obj({ id: RowId, screen: ScreenId, part: Part, thread: Thread });

/** A comment as Pi gets it. */
export type Sent = Static<typeof Sent>;

/** People a thread asks. */
const Mentioned = opt(arr(obj({ person: PersonId, name: str() }), { max: 10 }));

export const Note = obj({
	id: RowId,
	page: RowId,
	section: Title,
	by: Author,
	text: Words,
	at: EpochMs,
	spot: opt(obj({ x: Place, y: Place })),
});

/** A sticky note beside a section; `spot` is where someone put it, from the section's corner. */
export type Note = Static<typeof Note>;

export const Pick = obj({ page: RowId, section: Title, screen: ScreenId, by: Author, heard: bool() });

/** The option one person picked in a section; `heard` says that Pi knows. */
export type Pick = Static<typeof Pick>;

const TabId = str({ min: 1, max: 60 });

const Can = oneOf("look", "join", "all");

/** What someone may do on a mockup: look, take part, or everything. */
export type Can = Static<typeof Can>;

const Here = obj({ tab: TabId, by: Author, can: Can });

/** Someone who has the mockup open, once for each of their tabs. */
export type Here = Static<typeof Here>;

const Busy = obj({ screen: ScreenId, until: EpochMs });

const Area = obj({ x: Place, y: Place, w: Place, h: Place });

/** What of a page a person sees, in the canvas's own units. */
export type Area = Static<typeof Area>;

const Moving = union([
	obj({ kind: lit("cursor"), page: RowId, x: Place, y: Place }),
	obj({ kind: lit("sees"), page: RowId, area: Area }),
	obj({ kind: lit("away") }),
]);

/** What a person does on the canvas now: where they point, what they see, or that they left it. */
export type Moving = Static<typeof Moving>;

export const Motion = obj({ tab: TabId, key: str(), moving: Moving });

/** What someone does on the canvas, as the others get it. */
export type Motion = Static<typeof Motion>;

const Html = str({ min: 1, max: HTML_MAX });

const Edit = obj({ old: str({ min: 1, max: HTML_MAX }), new: str({ max: HTML_MAX }) });

/** A screen as an agent writes it: a new one whole, one that exists only in what changes. */
export const ScreenDraft = {
	screen: described(ScreenId, "Your short name for the screen, in kebab case. An existing one is changed."),
	title: opt(described(Title, "What the screen is, in a few words. Needed for a new one.")),
	page: opt(described(Title, "The page it is on, by title; made when new. Omit for the first page.")),
	section: opt(described(Title, 'The row it stands in, by its heading, such as "Choose a hut, three ways".')),
	option: opt(described(str({ min: 1, max: 3 }), "A letter, for ways people choose from in one section: A, B, C.")),
	width: opt(described(Side, "In pixels: 390 for a phone, 1280 for a desktop.")),
	height: opt(
		described(Side, "In pixels. The content fits it, or scrolls below it where the body has `data-scroll`."),
	),
	look: opt(described(Look, "`roam` for a Pi Roam plugin, drawn with Pi Roam's own parts and pages.")),
	html: opt(described(Html, "The whole screen: styles in a `style` element, then the body's content.")),
	edits: opt(
		described(
			arr(Edit, { min: 1, max: 50 }),
			"Instead of `html`, for a small change: each `old` stands exactly once.",
		),
	),
	before: opt(described(ScreenId, "Put it before this screen of its section. Omit to keep its place, or go last.")),
};

export const Drawing = obj(ScreenDraft);

/** A screen to write. */
export type Drawing = Static<typeof Drawing>;

const Source = obj({ html: str(), version: int() });

export const Heard = obj({ comments: arr(Comment), picks: arr(Pick) });

/** What people said and picked, as Pi hears it with a message. */
export type Heard = Static<typeof Heard>;

const Token = obj({
	name: str({ min: 1, max: 40, pattern: "^[a-z][a-z0-9-]*$" }),
	kind: oneOf("colour", "type", "font", "space", "corner", "shadow", "motion", "other"),
	label: str({ min: 1, max: 60 }),
	value: str({ min: 1, max: 1000 }),
	dark: opt(str({ min: 1, max: 1000 })),
	about: opt(str({ max: 300 })),
	choices: opt(
		arr(
			obj({
				label: str({ min: 1, max: 40 }),
				value: str({ min: 1, max: 1000 }),
				dark: opt(str({ min: 1, max: 1000 })),
			}),
			{ max: 12 },
		),
	),
});

/** A named value of a design system, `--name` in a screen's styles; `choices` are others worth trying. */
export type Token = Static<typeof Token>;

const SystemPart = obj({
	name: str({ min: 1, max: 80 }),
	about: opt(str({ max: 1000 })),
	states: arr(obj({ label: str({ min: 1, max: 60 }), html: str({ min: 1, max: 20_000 }) }), { max: 12 }),
});

const Rule = obj({ kind: oneOf("words", "always", "never"), text: str({ min: 1, max: 400 }) });

const GoodScreen = obj({ title: Title, width: Side, height: Side, html: str({ min: 1, max: 60_000 }) });

export const System = obj({
	about: str({ max: 1000 }),
	scheme: oneOf("light", "dark"),
	tokens: arr(Token, { max: 200 }),
	css: str({ max: 200_000 }),
	parts: arr(SystemPart, { max: 80 }),
	rules: arr(Rule, { max: 60 }),
	screens: arr(GoodScreen, { max: 6 }),
});

/**
 * How everything of a product looks and speaks: `about` its feel and its people, `tokens` its values, `css` the classes
 * its `parts` are made of, and finished `screens` to copy.
 */
export type System = Static<typeof System>;

export const SystemChange = {
	about: opt(described(str({ min: 1, max: 1000 }), "How it feels and who uses it, in two sentences.")),
	scheme: opt(described(oneOf("light", "dark"), "What it is by default.")),
	tokens: opt(
		described(
			arr(Token, { max: 200 }),
			"Values with a job, by name: added, or changed where the name exists. `main` in place of a colour's name, `dark` " +
				"for its dark version, `choices` for others worth trying.",
		),
	),
	css: opt(described(str({ max: 200_000 }), "The classes the parts are made of. Replaces what was there.")),
	parts: opt(described(arr(SystemPart, { max: 80 }), "Added, or changed where the name exists.")),
	rules: opt(described(arr(Rule, { max: 60 }), "All of them: replaces what was there.")),
	screens: opt(described(arr(GoodScreen, { max: 6 }), "Good screens to copy. Added, or changed by title.")),
	remove: opt(
		described(arr(str({ min: 1, max: 120 }), { max: 100 }), "Tokens, parts and good screens to take out, by name."),
	),
};

export const Changes = obj(SystemChange);

/** What to change in a design system; what is left out stays. */
export type SystemChanges = Static<typeof Changes>;

/** A whole page an open page drew, as gzip in Base64 because a link closes on more than 1 MiB, and what is wrong in it. */
export const Handed = obj({ packed: str({ max: 900_000 }), faults: arr(str({ max: 300 }), { max: 40 }) });

/** A design system: how a product looks and speaks. Kept in a project, it is there for every session below. */
export const SystemKind = mockupsPlugin.thing("system", {
	version: 1,
	make: { atLeast: editor },
	input: obj({ system: System }),
	state: { system: System },
	methods: { write: method(Changes), replace: method(obj({ system: System })) },
	ticks: {
		read: { label: messages.message("tickRead"), gives: ["system"], atLeast: viewer },
		edit: { label: messages.message("tickEdit"), gives: ["read", "write", "replace"], atLeast: editor },
	},
});

/** A design system's id. */
export type SystemId = IdOf<typeof SystemKind>;

export const SystemId = str<SystemId>();

/** The looks that come with the plugin. */
export const Starter = oneOf("work", "phone", "site", "console");

export type Starter = Static<typeof Starter>;

export const Tuned = arr(obj({ name: str({ min: 1, max: 40 }), value: str({ min: 1, max: 1000 }) }), { max: 60 });

export const StyleFrom = union([
	obj({ kind: lit("starter"), starter: Starter }),
	obj({ kind: lit("system"), system: SystemId }),
	obj({ kind: lit("none") }),
]);

/** Where a mockup's look comes from: a design system, a look that comes with the plugin, or its screens themselves. */
export type StyleFrom = Static<typeof StyleFrom>;

export const Style = obj({ from: StyleFrom, name: str(), look: union([System, nul()]), tuned: Tuned });

/**
 * A mockup's look, as a page draws with it: none for screens that bring their own. `tuned` are tokens with another
 * value on this mockup only.
 */
export type Style = Static<typeof Style>;

/** The most a picture of a built page takes, as Base64. */
const PICTURE_MAX = 4_000_000;

export const Picture = str({ max: PICTURE_MAX, pattern: "^data:image/(png|jpeg|webp);base64," });

const Frame = obj({ x: num(), y: num(), w: num(), h: num() });

const Difference = obj({
	part: str({ max: 120 }),
	built: str({ max: 300 }),
	mockup: str({ max: 300 }),
	at: opt(Frame),
	drawnAt: Frame,
});

/** Where a built page differs from its mockup; `at` is the part there, `drawnAt` on the mockup. */
export type Difference = Static<typeof Difference>;

export const Check = obj({
	screen: ScreenId,
	version: int({ min: 1 }),
	url: str({ max: 2000 }),
	at: EpochMs,
	parts: int(),
	width: int(),
	height: int(),
	differences: arr(Difference, { max: 100 }),
});

/** A built page beside its screen: how many `parts` were looked for, and which differ. */
export type Check = Static<typeof Check>;

/** The card in the conversation that stands for a round: the newest one left in it. */
export const RoundCard = obj({ round: int(), card: str() });
export type RoundCard = Static<typeof RoundCard>;

/** A mockup: screens on pages, with notes, comments and picks by people and Pi. */
export const MockupKind = mockupsPlugin.thing("mockup", {
	version: 4,
	make: { atLeast: editor },
	state: {
		round: int(),
		pages: arr(Page),
		screens: arr(Screen),
		notes: arr(Note),
		comments: arr(Line),
		picks: arr(Pick),
		busy: arr(Busy),
		here: arr(Here),
		me: str(),
		style: Style,
		checks: arr(Check),
		asked: arr(ScreenId),
		cards: arr(RoundCard),
	},
	events: { motion: Motion },
	methods: {
		/** A screen's HTML, its newest or an earlier version's. */
		source: method(obj({ screen: ScreenId, version: opt(int()) }), Source),
		move: method(obj({ tab: TabId, moving: Moving })),
		thread: method(Tail, Thread),
		/** Adds a comment, and asks those it mentions. */
		comment: method(obj({ id: RowId, screen: ScreenId, part: Part, spot: Spot, text: Words, asks: Mentioned })),
		/** Adds a reply, which also answers what the caller was asked there. */
		reply: method(obj({ comment: RowId, text: Words, asks: Mentioned })),
		/** Waits no longer for one of those asked, or for anyone. */
		stopWaiting: method(obj({ comment: RowId, request: opt(str<RequestId>()) })),
		resolve: method(obj({ comment: RowId, resolved: bool() })),
		/** Adds a note, or changes the one with its id: what is left out stays. */
		note: method(
			obj({
				id: RowId,
				page: opt(RowId),
				section: opt(Title),
				text: opt(Words),
				spot: opt(obj({ x: Place, y: Place })),
			}),
		),
		removeNote: method(obj({ id: RowId })),
		/** The caller's one choice in a section; null takes it back. */
		pick: method(obj({ page: RowId, section: Title, screen: union([ScreenId, nul()]) })),
		/** What a page found wrong when it drew a version. */
		faults: method(obj({ screen: ScreenId, version: int(), faults: arr(str({ max: 300 }), { max: 20 }) })),
		draw: method(Drawing, Screen),
		/** Changes where the look comes from, or tries other values for some of its tokens. */
		restyle: method(obj({ from: opt(StyleFrom), tuned: opt(Tuned) })),
		/** A screen of Pi Roam's own parts as an open page draws it. */
		drawing: method(obj({ screen: ScreenId }), Handed),
		/** A page hands over the drawing that was asked for. */
		hand: method(obj({ screen: ScreenId, drawing: Handed })),
		/** Keeps how a built page compares with a screen, in place of the last time. */
		check: method(obj({ check: Check, picture: Picture })),
		picture: method(obj({ screen: ScreenId }), Picture),
		removeScreen: method(obj({ screen: ScreenId })),
		renamePage: method(obj({ page: Title, title: Title })),
		removePage: method(obj({ page: Title })),
		/** Says which screens are about to change. */
		start: method(obj({ screens: arr(ScreenId, { min: 1, max: 50 }) })),
		/** Leaves a card of this round in the conversation, in place of the one before. */
		leaveCard: method(obj({}), RoundCard),
		/** Agents only: a message brings these comments. Answers those that weren't sent yet. */
		send: method(obj({ comments: arr(RowId, { max: COMMENTS_MAX }) }), arr(Sent)),
		/** Agents only: a run of the agent starts, and hears what wasn't answered yet; the same run gets the same. */
		hear: method(obj({ run: str({ min: 1, max: 200 }) }), Heard),
	},
	ticks: {
		read: {
			label: messages.message("tickRead"),
			gives: [
				"round",
				"pages",
				"screens",
				"notes",
				"comments",
				"picks",
				"busy",
				"here",
				"me",
				"motion",
				"style",
				"checks",
				"asked",
				"cards",
				"source",
				"picture",
				"thread",
				"move",
			],
			atLeast: viewer,
		},
		join: {
			label: messages.message("tickJoin"),
			gives: ["read", "comment", "reply", "stopWaiting", "resolve", "note", "removeNote", "pick", "faults", "hand"],
			atLeast: participant,
		},
		edit: {
			label: messages.message("tickEdit"),
			gives: [
				"join",
				"draw",
				"restyle",
				"drawing",
				"check",
				"removeScreen",
				"renamePage",
				"removePage",
				"start",
				"leaveCard",
				"send",
				"hear",
			],
			atLeast: editor,
		},
	},
});

/** A mockup's id. */
export type MockupId = IdOf<typeof MockupKind>;

export const MockupId = str<MockupId>();

const CommentsSubject = obj({
	workspace: WorkspaceId,
	mockup: MockupId,
	comments: arr(RowId, { min: 1, max: COMMENTS_MAX }),
});

export type CommentsSubject = Static<typeof CommentsSubject>;

/** Comments in a message to Pi: with the message, they are sent. */
export const CommentsMention = defineMentionType(mockupsPlugin.id("comments"), CommentsSubject);

/** A question to someone in a comment's thread, in their Inbox. */
export const Asked = mockupsPlugin.request("asked", {
	version: 1,
	input: obj({ mockup: MockupId, comment: RowId, text: Words }),
	answer: obj({ text: Words }),
	answeredBy: { atLeast: participant },
	title: messages.message("askedTitle"),
	describe: ({ text }) => text,
});

export const CanvasView = mockupsPlugin.view("canvas");
export const SystemView = mockupsPlugin.view("system");

/** Held by each open tab of a mockup: who holds one is here. */
export const ViewerRemote = mockupsPlugin.remote("viewer", {
	version: 1,
	params: { workspace: WorkspaceId, mockup: MockupId, tab: TabId, can: Can },
	hostAddress: () => Server(),
	admission: obj({}),
	methods: {},
});

export const FRAME = mockupsPlugin.route("frame");

/** The icons and fonts of the looks. */
export const KIT = mockupsPlugin.route("kit");

/** Pi Roam's own pages, as a plugin's part is drawn on them. */
export const ROAM = mockupsPlugin.route("roam");
