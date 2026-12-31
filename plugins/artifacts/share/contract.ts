// What a kind of artifact uses of this plugin: what people and Pi say about a thing, and who has it open. Any thing
// whose kind has the ticks `read`, `join` and `edit` can have both. Kinds hold a copy of this folder.
import {
	arr,
	bool,
	EpochMs,
	int,
	lit,
	method,
	num,
	obj,
	oneOf,
	opt,
	PersonId,
	type RequestId,
	Server,
	type Static,
	str,
	type ThingId,
	union,
	WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { defineMentionType } from "@earendil-works/pi-roam/v1/mentions";
import { Style } from "./looks.ts";
import { artifactsPlugin } from "./plugin.ts";

/** The most comments an artifact holds. */
export const COMMENTS_MAX = 500;

/** How much a thread holds: past this, people start a new comment. */
export const THREAD_MAX = 200;

const Artifact = str<ThingId>();
export const Words = str({ min: 1, max: 4000 });
export const RowId = str({ min: 1, max: 60 });
export const Place = num({ min: -1_000_000, max: 1_000_000 });

export const Author = obj({ key: str(), name: str(), agent: bool() });

/** Who wrote something, with the name they had then; `key` is the same wherever they are. */
export type Author = Static<typeof Author>;

export const Part = obj({ name: str({ max: 120 }), path: str({ max: 1000 }), text: str({ max: 200 }) });

/**
 * A part of a piece (a screen, a slide), as a page finds it again: by the name its HTML gives it, or else by its place
 * and text. An empty `path` is the whole piece.
 */
export type Part = Static<typeof Part>;

export const Spot = obj({ x: num({ min: 0, max: 1 }), y: num({ min: 0, max: 1 }) });
export type Spot = Static<typeof Spot>;

export const Said = obj({ by: Author, text: Words, at: EpochMs, edited: opt(EpochMs) });

/** One thing somebody said in a thread. No two of a thread have the same `at`. */
export type Said = Static<typeof Said>;

export const Ask = obj({ person: PersonId, name: str(), key: str(), request: str<RequestId>() });

/** Someone a thread waits for, with the question in their Inbox; `key` is theirs as an `Author`. */
export type Ask = Static<typeof Ask>;

const About = { id: RowId, on: RowId, part: Part, spot: Spot };

export const Comment = obj({
	...About,
	said: arr(Said, { min: 1, max: THREAD_MAX }),
	resolved: bool(),
	heard: bool(),
});

/**
 * What people and Pi say about a part of the piece `on`: `spot` is where the part was (a share of the piece's width
 * and height), for when it is gone, and `heard` says that everything people said was sent to Pi.
 */
export type Comment = Static<typeof Comment>;

export const Line = obj({
	...About,
	first: Said,
	last: Said,
	count: int({ min: 1 }),
	wrote: arr(obj({ by: Author, at: EpochMs })),
	edited: opt(EpochMs),
	asks: arr(Ask),
	resolved: bool(),
	heard: bool(),
});

/**
 * A comment without its whole thread, which can be long: how it starts and ends (both cut short), how much there is,
 * when each person first wrote in it, and when someone last changed their words.
 */
export type Line = Static<typeof Line>;

export const Thread = obj({ first: Said, earlier: int(), last: arr(Said) });

/** A thread as it is read: its first words, how many are left out after them, and the newest. */
export type Thread = Static<typeof Thread>;

export const Sent = obj({ id: RowId, on: RowId, part: Part, thread: Thread });

/** A comment as Pi gets it. */
export type Sent = Static<typeof Sent>;

/** People a thread asks. */
const Mentioned = opt(arr(obj({ person: PersonId, name: str() }), { max: 10 }));

/** `before`: where in the thread to stop, for what is earlier than what one has; its end otherwise. */
const Tail = obj({ comment: RowId, last: int({ min: 1, max: THREAD_MAX }), before: opt(int({ min: 1 })) });

const OneSaid = { comment: RowId, at: EpochMs };

const TabId = str({ min: 1, max: 60 });

const Can = oneOf("look", "join", "all");

/** What someone may do on an artifact: look, take part, or everything. */
export type Can = Static<typeof Can>;

const Here = obj({ tab: TabId, by: Author, can: Can });

/** Someone who has the artifact open, once for each of their tabs. */
export type Here = Static<typeof Here>;

const Area = obj({ x: Place, y: Place, w: Place, h: Place });

/** What of a page a person sees, in its own units. */
export type Area = Static<typeof Area>;

const Moving = union([
	obj({ kind: lit("cursor"), page: RowId, x: Place, y: Place }),
	obj({ kind: lit("sees"), page: RowId, area: Area }),
	obj({ kind: lit("away") }),
]);

/** What a person does on a page now: where they point, what they see, or that they left it. */
export type Moving = Static<typeof Moving>;

export const Motion = obj({ tab: TabId, key: str(), moving: Moving });

/** What someone does on an artifact, as the others get it. */
export type Motion = Static<typeof Motion>;

const OfArtifact = { workspace: WorkspaceId, artifact: Artifact };

/** What is said about an artifact. Its ticks are the ones the caller has on the thing. */
export const Talk = artifactsPlugin.remote("talk", {
	version: 1,
	params: OfArtifact,
	hostAddress: () => Server(),
	admission: obj({}),
	state: { comments: arr(Line), here: arr(Here), me: str() },
	events: { motion: Motion },
	methods: {
		thread: method(Tail, Thread),
		move: method(obj({ tab: TabId, moving: Moving })),
		/** Adds a comment, and asks those it mentions. */
		comment: method(obj({ ...About, text: Words, asks: Mentioned })),
		/** Adds a reply, which also answers what the caller was asked there. */
		reply: method(obj({ comment: RowId, text: Words, asks: Mentioned })),
		/** Waits no longer for one of those asked, or for anyone. */
		stopWaiting: method(obj({ comment: RowId, request: opt(str<RequestId>()) })),
		resolve: method(obj({ comment: RowId, resolved: bool() })),
		/** Changes the caller's own words, which Pi then hasn't heard. Asks nobody. */
		change: method(obj({ ...OneSaid, text: Words })),
		/** Removes the caller's own words; the first ones with the whole comment, unless others replied. */
		takeBack: method(obj(OneSaid)),
		/** Removes anyone's words; the first ones with the whole comment. */
		remove: method(obj(OneSaid)),
		/** Agents only: a message brings these comments. Answers those that weren't sent yet. */
		send: method(obj({ comments: arr(RowId, { max: COMMENTS_MAX }) }), arr(Sent)),
		/** Pieces are gone, and what was said about them with them. */
		drop: method(obj({ on: arr(RowId) })),
	},
	ticks: {
		read: { gives: ["comments", "here", "me", "motion", "thread", "move"] },
		join: { gives: ["read", "comment", "reply", "stopWaiting", "resolve", "change", "takeBack"] },
		edit: { gives: ["join", "send", "drop", "remove"] },
	},
});

/** What this plugin keeps of an artifact, for its kind's own server code. */
export const Keeping = artifactsPlugin.remote("keeping", {
	version: 1,
	params: { artifact: Artifact },
	hostAddress: () => Server(),
	admission: obj({}),
	methods: {
		/** The artifact is gone, and with it what was said about it and its look. */
		end: method(obj({})),
		/** Takes over the comments a kind kept itself before. */
		adopt: method(obj({ comments: arr(Comment) })),
		/** Takes over the look a kind kept itself before. */
		adoptLook: method(obj({ style: Style })),
	},
});

/** Held by each open tab of an artifact: who holds one is here. */
export const Viewer = artifactsPlugin.remote("viewer", {
	version: 1,
	params: { ...OfArtifact, tab: TabId, can: Can },
	hostAddress: () => Server(),
	admission: obj({}),
	methods: {},
});

const CommentsSubject = obj({ ...OfArtifact, kind: str(), comments: arr(RowId, { min: 1, max: COMMENTS_MAX }) });

export type CommentsSubject = Static<typeof CommentsSubject>;

/** Comments in a message to Pi: with the message, they are sent. */
export const CommentsMention = defineMentionType(artifactsPlugin.id("comments"), CommentsSubject);
