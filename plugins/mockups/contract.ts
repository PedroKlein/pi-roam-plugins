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
	participant,
	Server,
	type Static,
	str,
	union,
	viewer,
	WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { messages } from "./messages.ts";
import { mockupsPlugin } from "./plugin.ts";

/** The most characters a screen's HTML holds. */
const HTML_MAX = 400_000;

/** The widest or tallest a screen may be, in its own pixels. */
const SIDE_MAX = 4000;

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

const Said = obj({ by: Author, text: Words, at: EpochMs });

export const Comment = obj({
	id: RowId,
	screen: ScreenId,
	part: Part,
	spot: Spot,
	said: arr(Said, { min: 1, max: 200 }),
	resolved: bool(),
	heard: bool(),
});

/**
 * What people and Pi say about a part of a screen: `spot` is where the part was (a share of the screen's width and
 * height), for when it is gone, and `heard` says that Pi knows everything said.
 */
export type Comment = Static<typeof Comment>;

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
	height: opt(described(Side, "In pixels. The whole content must fit.")),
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

/** A mockup: screens on pages, with notes, comments and picks by people and Pi. */
export const MockupKind = mockupsPlugin.thing("mockup", {
	version: 1,
	make: { atLeast: editor },
	state: {
		round: int(),
		pages: arr(Page),
		screens: arr(Screen),
		notes: arr(Note),
		comments: arr(Comment),
		picks: arr(Pick),
		busy: arr(Busy),
		here: arr(Here),
		me: str(),
	},
	events: { motion: Motion },
	methods: {
		/** A screen's HTML, its newest or an earlier version's. */
		source: method(obj({ screen: ScreenId, version: opt(int()) }), Source),
		move: method(obj({ tab: TabId, moving: Moving })),
		comment: method(obj({ id: RowId, screen: ScreenId, part: Part, spot: Spot, text: Words })),
		reply: method(obj({ comment: RowId, text: Words })),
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
		removeScreen: method(obj({ screen: ScreenId })),
		renamePage: method(obj({ page: Title, title: Title })),
		removePage: method(obj({ page: Title })),
		/** Says which screens are about to change. */
		start: method(obj({ screens: arr(ScreenId, { min: 1, max: 50 }) })),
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
				"source",
				"move",
			],
			atLeast: viewer,
		},
		join: {
			label: messages.message("tickJoin"),
			gives: ["read", "comment", "reply", "resolve", "note", "removeNote", "pick", "faults"],
			atLeast: participant,
		},
		edit: {
			label: messages.message("tickEdit"),
			gives: ["join", "draw", "removeScreen", "renamePage", "removePage", "start", "hear"],
			atLeast: editor,
		},
	},
});

/** A mockup's id. */
export type MockupId = IdOf<typeof MockupKind>;

export const MockupId = str<MockupId>();

export const CanvasView = mockupsPlugin.view("canvas");

/** Held by each open tab of a mockup: who holds one is here. */
export const ViewerRemote = mockupsPlugin.remote("viewer", {
	version: 1,
	params: { workspace: WorkspaceId, mockup: MockupId, tab: TabId, can: Can },
	hostAddress: () => Server(),
	admission: obj({}),
	methods: {},
});

export const FRAME = mockupsPlugin.route("frame");

/** Pi Roam's own pages, as a plugin's part is drawn on them. */
export const ROAM = mockupsPlugin.route("roam");
