// What the facets share: an explainer with its parts, and what each part was recorded or read from. What is said about
// it, and who is here, Artifacts keeps.
import {
	arr,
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
	opt,
	participant,
	Session,
	SessionId,
	type Static,
	str,
	union,
	viewer,
} from "@earendil-works/pi-roam/v1";
import { Part as Element } from "./artifacts/contract.ts";
import { messages } from "./messages.ts";
import { explainersPlugin } from "./plugin.ts";

/** The most characters a part's HTML holds. */
const HTML_MAX = 400_000;
/** The most characters a recording holds: it goes to every page that shows it. */
export const RECORDING_MAX = 500_000;
/** The most characters of a file that are kept as what a part was read from. */
export const LINES_MAX = 4000;

const slug = { min: 1, max: 60, pattern: "^[a-z0-9]+(-[a-z0-9]+)*$" } as const;

export const Title = str({ min: 1, max: 120 });
export const PieceId = str(slug);
export const RecordingId = str(slug);
const Path = str({ min: 1, max: 1000 });

/** Lines of a file as they were when the agent read them. */
export const ReadFile = obj({
	kind: lit("file"),
	/** As the agent named it, and where it is. */
	file: Path,
	path: Path,
	from: int({ min: 1 }),
	to: int({ min: 1 }),
	text: str({ max: LINES_MAX }),
	at: EpochMs,
});

const ReadPage = obj({ kind: lit("page"), url: str({ max: 2000, pattern: "^https?://" }), title: Title, at: EpochMs });

export const Source = union([ReadFile, ReadPage]);

/** What a part says was read in. */
export type Source = Static<typeof Source>;

/** The part it says more about, and the element of it that somebody pointed at. */
const Under = obj({ piece: PieceId, at: Element });

export const Piece = obj({
	id: PieceId,
	title: Title,
	under: union([Under, nul()]),
	sources: arr(Source, { max: 12 }),
	recordings: arr(RecordingId, { max: 6 }),
	version: int({ min: 1 }),
	round: int({ min: 1 }),
	madeRound: int({ min: 1 }),
	place: num(),
	faults: arr(str({ max: 300 }), { max: 20 }),
});

/**
 * A part of an explainer without its HTML: `round` is the round that drew this version, `madeRound` the one that made
 * the part, and `faults` what a page found wrong when it drew this version.
 */
export type Piece = Static<typeof Piece>;

export const Recording = obj({
	id: RecordingId,
	how: str({ min: 1, max: 400 }),
	file: Path,
	size: int(),
	at: EpochMs,
	/** The files it ran, as they were then. */
	of: arr(obj({ file: Path, path: Path, hash: str({ max: 64 }) }), { max: 12 }),
	version: int({ min: 1 }),
});

/** What a program really did, from a file it wrote: `how` is the command, and `at` when the file was last written. */
export type Recording = Static<typeof Recording>;

const Html = str({ min: 1, max: HTML_MAX });
const Edit = obj({ old: str({ min: 1, max: HTML_MAX }), new: str({ max: HTML_MAX }) });

/** A part as an agent writes it: a new one whole, one that exists only in what changes. */
export const PieceDraft = {
	part: described(PieceId, "Your short name for the part, in kebab case. An existing one is changed."),
	title: opt(
		described(Title, "What the part shows, in a few words. Needed for a new one. It is drawn as its heading."),
	),
	html: opt(
		described(Html, "What is below the heading: styles of its own in a `style` element, content, a `script`."),
	),
	edits: opt(
		described(
			arr(Edit, { min: 1, max: 50 }),
			"Instead of `html`, for a small change: each `old` stands exactly once.",
		),
	),
	before: opt(described(PieceId, "Put it before this part. Omit to keep its place, or go last.")),
	recordings: opt(
		described(arr(RecordingId, { max: 6 }), "Recordings it draws: its script finds each in `data[id]`."),
	),
};

export const Drawing = obj({ ...PieceDraft, under: opt(Under), sources: opt(arr(Source, { max: 12 })) });

/** A part to write. */
export type Drawing = Static<typeof Drawing>;

const Whole = obj({
	html: str(),
	version: int(),
	recordings: arr(obj({ id: RecordingId, text: str() })),
});

/** The card in the conversation that stands for a round: the newest one left in it. */
export const RoundCard = obj({ round: int(), card: str() });
export type RoundCard = Static<typeof RoundCard>;

/** An explainer: parts in their order, each with the ones that say more about it. */
export const ExplainerKind = explainersPlugin.thing("explainer", {
	version: 1,
	make: { atLeast: editor },
	state: {
		round: int(),
		pieces: arr(Piece),
		recordings: arr(Recording),
		cards: arr(RoundCard),
	},
	methods: {
		/** A part's HTML, its newest or an earlier version's, with the recordings it draws. */
		source: method(obj({ piece: PieceId, version: opt(int()) }), Whole),
		recording: method(obj({ recording: RecordingId }), obj({ text: str() })),
		/** What a page found wrong when it drew a version. */
		faults: method(obj({ piece: PieceId, version: int(), faults: arr(str({ max: 300 }), { max: 20 }) })),
		draw: method(Drawing, Piece),
		record: method(obj({ recording: Recording, text: str({ max: RECORDING_MAX }) })),
		/** Takes a part out, with those that say more about it. */
		removePiece: method(obj({ piece: PieceId })),
		/** Leaves a card of this round in the conversation, in place of the one before. */
		leaveCard: method(obj({}), RoundCard),
		/** Agents only: a run of the agent starts. What it draws after people wrote is a new round. */
		hear: method(obj({ run: str({ min: 1, max: 200 }) })),
	},
	ticks: {
		read: {
			label: messages.message("tickRead"),
			gives: ["round", "pieces", "recordings", "cards", "source", "recording"],
			atLeast: viewer,
		},
		join: { label: messages.message("tickJoin"), gives: ["read", "faults"], atLeast: participant },
		edit: {
			label: messages.message("tickEdit"),
			gives: ["join", "draw", "record", "removePiece", "leaveCard", "hear"],
			atLeast: { people: editor, agents: participant },
		},
	},
});

/** An explainer's id. */
export type ExplainerId = IdOf<typeof ExplainerKind>;

export const ExplainerId = str<ExplainerId>();

const Changed = obj({
	piece: PieceId,
	file: Path,
	/** Where the lines it was read from began, or the recording that ran it. */
	from: union([int(), RecordingId]),
	isGone: opt(lit(true)),
});

/** A file that no longer is what a part was read from, or recorded with. */
export type Changed = Static<typeof Changed>;

/** What only the machine a session works on knows. Its ticks are named like the session's own. */
export const Checking = explainersPlugin.remote("checking", {
	version: 1,
	params: { session: SessionId },
	hostAddress: ({ session }) => Session({ session }),
	admission: obj({}),
	methods: {
		/** Which files an explainer was read from or recorded with changed since. */
		changed: method(obj({ explainer: ExplainerId }), arr(Changed)),
	},
	ticks: { read: { gives: ["changed"] } },
});

export const PagesView = explainersPlugin.view("pages");
