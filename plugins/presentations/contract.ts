// What the facets share: a deck with its slides, and who presents it. What is said about it, and who is here, Artifacts
// keeps.
import {
	arr,
	described,
	EpochMs,
	editor,
	type IdOf,
	int,
	method,
	nul,
	num,
	obj,
	opt,
	participant,
	Server,
	type Static,
	str,
	union,
	viewer,
	WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { Author } from "./artifacts/contract.ts";
import { messages } from "./messages.ts";
import { presentationsPlugin } from "./plugin.ts";

/** The most characters a slide's HTML holds. */
const HTML_MAX = 400_000;

/** Every slide's width and height, in its own pixels. */
export const SLIDE = { w: 1280, h: 720 } as const;

export const Title = str({ min: 1, max: 120 });
export const SlideId = str({ min: 1, max: 60, pattern: "^[a-z0-9]+(-[a-z0-9]+)*$" });
const Notes = str({ max: 4000 });
export const Minutes = int({ min: 1, max: 600 });

export const Slide = obj({
	id: SlideId,
	title: Title,
	notes: Notes,
	version: int({ min: 1 }),
	round: int({ min: 1 }),
	madeRound: int({ min: 1 }),
	place: num(),
	faults: arr(str({ max: 300 }), { max: 20 }),
});

/**
 * A slide without its HTML: `notes` is what its speaker says, `round` the round that drew this version, `madeRound` the
 * one that made the slide, and `faults` what a page found wrong when it drew this version.
 */
export type Slide = Static<typeof Slide>;

const Busy = obj({ slide: SlideId, until: EpochMs });

const Html = str({ min: 1, max: HTML_MAX });

const Edit = obj({ old: str({ min: 1, max: HTML_MAX }), new: str({ max: HTML_MAX }) });

/** A slide as an agent writes it: a new one whole, one that exists only in what changes. */
export const SlideDraft = {
	slide: described(SlideId, "Your short name for the slide, in kebab case. An existing one is changed."),
	title: opt(described(Title, "What the slide says, in a few words. Needed for a new one.")),
	notes: opt(described(Notes, "What the speaker says on it, in a few plain sentences. People watching never see it.")),
	html: opt(described(Html, "The whole slide: styles of its own in a `style` element, then its content.")),
	edits: opt(
		described(
			arr(Edit, { min: 1, max: 50 }),
			"Instead of `html`, for a small change: each `old` stands exactly once.",
		),
	),
	before: opt(described(SlideId, "Put it before this slide. Omit to keep its place, or go last.")),
};

export const Drawing = obj(SlideDraft);

/** A slide to write. */
export type Drawing = Static<typeof Drawing>;

const Source = obj({ html: str(), version: int() });

/** The card in the conversation that stands for a round: the newest one left in it. */
export const RoundCard = obj({ round: int(), card: str() });
export type RoundCard = Static<typeof RoundCard>;

const Presenting = obj({ by: Author, slide: str() });

/** Who shows the deck to the others now, and where they are in it. */
export type Presenting = Static<typeof Presenting>;

/** A deck: slides in their order. */
export const DeckKind = presentationsPlugin.thing("deck", {
	version: 1,
	make: { atLeast: editor },
	state: {
		round: int(),
		/** How long it takes to give; null while nobody said. */
		minutes: union([Minutes, nul()]),
		slides: arr(Slide),
		busy: arr(Busy),
		cards: arr(RoundCard),
		presenting: union([Presenting, nul()]),
	},
	methods: {
		/** A slide's HTML, its newest or an earlier version's. */
		source: method(obj({ slide: SlideId, version: opt(int()) }), Source),
		/** What a page found wrong when it drew a version. */
		faults: method(obj({ slide: SlideId, version: int(), faults: arr(str({ max: 300 }), { max: 20 }) })),
		/** The presenter shows this slide now, or stops with null. */
		go: method(obj({ slide: union([SlideId, nul()]) })),
		draw: method(Drawing, Slide),
		plan: method(obj({ minutes: Minutes })),
		removeSlide: method(obj({ slide: SlideId })),
		/** Says which slides are about to change. */
		start: method(obj({ slides: arr(SlideId, { min: 1, max: 50 }) })),
		/** Leaves a card of this round in the conversation, in place of the one before. */
		leaveCard: method(obj({}), RoundCard),
		/** Agents only: a run of the agent starts. What it draws after people wrote is a new round. */
		hear: method(obj({ run: str({ min: 1, max: 200 }) })),
	},
	ticks: {
		read: {
			label: messages.message("tickRead"),
			gives: ["round", "minutes", "slides", "busy", "cards", "presenting", "source"],
			atLeast: viewer,
		},
		join: { label: messages.message("tickJoin"), gives: ["read", "faults", "go"], atLeast: participant },
		edit: {
			label: messages.message("tickEdit"),
			gives: ["join", "draw", "plan", "removeSlide", "start", "leaveCard", "hear"],
			atLeast: { people: editor, agents: participant },
		},
	},
});

/** A deck's id. */
export type DeckId = IdOf<typeof DeckKind>;

export const DeckId = str<DeckId>();

/** Held by the page of who presents a deck, for as long as they do. */
export const Presenter = presentationsPlugin.remote("presenter", {
	version: 1,
	params: { workspace: WorkspaceId, deck: DeckId },
	hostAddress: () => Server(),
	admission: obj({}),
	methods: {},
});

export const SlidesView = presentationsPlugin.view("slides");
