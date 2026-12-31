// What the facets share: a mockup with its screens, notes and picks. What is said about it, and who is here, Artifacts
// keeps.
import {
	arr,
	bool,
	described,
	EpochMs,
	editor,
	type IdOf,
	int,
	method,
	nul,
	num,
	obj,
	oneOf,
	opt,
	participant,
	type Static,
	str,
	union,
	viewer,
} from "@earendil-works/pi-roam/v1";
import { Author, Place, RowId, Words } from "./artifacts/contract.ts";
import { messages } from "./messages.ts";
import { mockupsPlugin } from "./plugin.ts";

/** The most characters a screen's HTML holds. */
const HTML_MAX = 400_000;

/** The widest or tallest a screen may be, in its own pixels. */
const SIDE_MAX = 4000;

export const Title = str({ min: 1, max: 120 });
const Side = int({ min: 40, max: SIDE_MAX });

export const ScreenId = str({ min: 1, max: 60, pattern: "^[a-z0-9]+(-[a-z0-9]+)*$" });

/** `plain` for any screen; `roam` for one drawn with Pi Roam's own parts, on one of Pi Roam's own pages. */
export const Look = oneOf("plain", "roam");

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

const Busy = obj({ screen: ScreenId, until: EpochMs });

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

export const Heard = obj({ picks: arr(Pick) });

/** What people picked, as Pi hears it with a message. */
export type Heard = Static<typeof Heard>;

/** A whole page an open page drew, as gzip in Base64 because a link closes on more than 1 MiB, and what is wrong in it. */
export const Handed = obj({ packed: str({ max: 900_000 }), faults: arr(str({ max: 300 }), { max: 40 }) });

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

/** A mockup: screens on pages, with notes and picks by people and Pi. */
export const MockupKind = mockupsPlugin.thing("mockup", {
	version: 5,
	make: { atLeast: editor },
	state: {
		round: int(),
		pages: arr(Page),
		screens: arr(Screen),
		notes: arr(Note),
		picks: arr(Pick),
		busy: arr(Busy),
		checks: arr(Check),
		asked: arr(ScreenId),
		cards: arr(RoundCard),
	},
	methods: {
		/** A screen's HTML, its newest or an earlier version's. */
		source: method(obj({ screen: ScreenId, version: opt(int()) }), Source),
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
		/** Agents only: a run of the agent starts, and hears what was picked; the same run gets the same. */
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
				"picks",
				"busy",
				"checks",
				"asked",
				"cards",
				"source",
				"picture",
			],
			atLeast: viewer,
		},
		join: {
			label: messages.message("tickJoin"),
			gives: ["read", "note", "removeNote", "pick", "faults", "hand"],
			atLeast: participant,
		},
		edit: {
			label: messages.message("tickEdit"),
			gives: [
				"join",
				"draw",
				"drawing",
				"check",
				"removeScreen",
				"renamePage",
				"removePage",
				"start",
				"leaveCard",
				"hear",
			],
			atLeast: { people: editor, agents: participant },
		},
	},
});

/** A mockup's id. */
export type MockupId = IdOf<typeof MockupKind>;

export const MockupId = str<MockupId>();

export const CanvasView = mockupsPlugin.view("canvas");

/** Pi Roam's own pages, as a plugin's part is drawn on them. */
export const ROAM = mockupsPlugin.route("roam");
