// What the facets share: a session's side chats and everything a person kept, as that person sees them, what the
// session's model does for them, and the entry that tells a side chat what happened in the main chat.
import {
	arr,
	bool,
	EpochMs,
	method,
	nul,
	obj,
	oneOf,
	PersonId,
	Server,
	Session,
	SessionId,
	type Static,
	str,
	union,
	whileFollowed,
} from "@earendil-works/pi-roam/v1";
import { ConversationKey } from "@earendil-works/pi-roam/v1/harness";
import { SendPart, WhenBusy } from "@earendil-works/pi-roam/v1/sessions";
import { adhdPlugin } from "./plugin.ts";

/** What a side chat starts with: what was said in the main chat, or nothing. */
export const StartWith = oneOf("chat", "nothing");

/** What a side chat starts with (see `StartWith`). */
export type StartWith = Static<typeof StartWith>;

const SideChat = obj({
	conversation: ConversationKey,
	question: str(),
	startWith: StartWith,
	askedAt: EpochMs,
	answeredAt: union([EpochMs, nul()]),
	seen: union([EpochMs, nul()]),
});

/** One side chat: its first question, when it was last asked and answered, and the answer its person last saw. */
export type SideChat = Static<typeof SideChat>;

const Ask = obj({
	/** The side chat to ask in, or what a new one starts with. */
	to: union([obj({ conversation: ConversationKey }), obj({ startWith: StartWith })]),
	parts: arr(SendPart, { min: 1, max: 1000 }),
	whenBusy: WhenBusy,
	requestId: str({ min: 1, max: 200 }),
});

/** A question to a side chat, or to a new one. */
export type Ask = Static<typeof Ask>;

const Written = union([obj({ text: str() }), obj({ error: str() })]);

/** What the model wrote from a side chat, or why there is nothing. */
export type Written = Static<typeof Written>;

const Which = { conversation: ConversationKey };

/** The caller's own side chats of a session. */
export const SideChats = adhdPlugin.remote("side-chats", {
	version: 1,
	params: { session: SessionId },
	hostAddress: ({ session }) => Session({ session }),
	admission: obj({}),
	state: { chats: whileFollowed(arr(SideChat)) },
	methods: {
		ask: method(Ask, obj(Which)),
		see: method(obj(Which), nul()),
		forget: method(obj(Which), nul()),
		/** The brief for a session that does what `answer` suggests. */
		brief: method(obj({ ...Which, answer: str({ min: 1 }) }), Written),
		/** What the main chat should know of the side chat. */
		summary: method(obj(Which), Written),
	},
	ticks: { send: { gives: ["chats", "ask", "see", "forget", "brief", "summary"] } },
});

const From = obj({ session: SessionId, name: str(), place: str() });

/** The session something came from, by the names it and the place it is in had. */
export type From = Static<typeof From>;

/**
 * Where a kept thing is: not sorted yet, to do, to remember, or in the session it came from, as a message for Pi or as
 * a note.
 */
export const Drawer = oneOf("unsorted", "todo", "remember", "message", "note");

/** Where a kept thing is (see `Drawer`). */
export type Drawer = Static<typeof Drawer>;

/** A day where the person is, such as `2026-01-31`. */
export const Day = str({ pattern: "^\\d{4}-\\d{2}-\\d{2}$" });

/** One small step of a todo. */
export const Step = obj({ id: str({ min: 1, max: 100 }), text: str({ min: 1, max: 1000 }), done: bool() });

/** One small step of a todo (see `Step`). */
export type Step = Static<typeof Step>;

const Kept = obj({
	id: str(),
	drawer: Drawer,
	parts: arr(SendPart),
	from: union([From, nul()]),
	/** The one being done now: at most one. */
	now: bool(),
	/** The day it comes back; out of sight until then. */
	day: union([Day, nul()]),
	steps: arr(Step),
	keptAt: EpochMs,
	doneAt: union([EpochMs, nul()]),
});

/** One thing a person kept. */
export type Kept = Static<typeof Kept>;

const WhichKept = { id: str({ min: 1, max: 100 }) };

/** All the caller kept, in every session and outside: what is open, and what got done in the last week. */
export const Desk = adhdPlugin.remote("desk", {
	version: 1,
	params: {},
	hostAddress: () => Server(),
	admission: obj({ person: PersonId }),
	state: { kept: whileFollowed(arr(Kept)) },
	methods: {
		/** Keeps something; the same `id` again changes nothing. */
		keep: method(
			obj({ ...WhichKept, drawer: Drawer, parts: arr(SendPart, { min: 1, max: 1000 }), from: union([From, nul()]) }),
			nul(),
		),
		/** Puts it elsewhere, to come back on `day` if it names one. */
		move: method(obj({ ...WhichKept, drawer: Drawer, day: union([Day, nul()]) }), nul()),
		/** Makes a todo the one being done now, or none. */
		focus: method(obj({ id: union([str(), nul()]) }), nul()),
		finish: method(obj({ ...WhichKept, done: bool() }), nul()),
		/** Replaces a todo's steps. */
		plan: method(obj({ ...WhichKept, steps: arr(Step, { max: 100 }) }), nul()),
		remove: method(obj(WhichKept), nul()),
	},
});

const Sorted = obj({ drawer: Drawer, day: union([Day, nul()]) });

/** Where something belongs. */
export type Sorted = Static<typeof Sorted>;

const Recap = obj({ wanted: str(), since: str(), waits: union([str(), nul()]) });

/** What the person wanted, what happened since they left, and what waits for them. */
export type Recap = Static<typeof Recap>;

/** What a session's model does for its people's attention. */
export const Helper = adhdPlugin.remote("helper", {
	version: 1,
	params: { session: SessionId },
	hostAddress: ({ session }) => Session({ session }),
	admission: obj({}),
	methods: {
		/** Finds where `text` belongs, `today` being the day where the person is. */
		sort: method(obj({ text: str({ min: 1, max: 10_000 }), today: Day }), Sorted),
		/** Tells what the main chat did after `left`; `null` when there is nothing to tell. */
		recap: method(obj({ left: EpochMs }), union([Recap, nul()])),
	},
	ticks: { send: { gives: ["sort", "recap"] } },
});

/** Tells a side chat what happened in the main chat, up to `at`. */
export const News = adhdPlugin.entry<{ readonly at: number }>("news");
