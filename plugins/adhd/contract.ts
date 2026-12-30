// What the facets share: a session's side chats and everything a person kept, as that person sees them, what the
// session's model does for them, their focus with the sessions it parks, and the entry that tells a side chat what
// happened in the main chat.
import {
	arr,
	bool,
	EpochMs,
	int,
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
import { SendPart, SessionWorkspace, WhenBusy } from "@earendil-works/pi-roam/v1/sessions";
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

const Time = int({ min: 0 });

const Focus = obj({
	/** The todo on the Desk that says what the person wants done. */
	todo: str({ min: 1, max: 100 }),
	/** The sessions it needs. */
	sessions: arr(SessionId, { max: 20 }),
	since: Time,
	/** When its time is up; `null` until the person stops. */
	until: union([Time, nul()]),
});

/** What a person focuses on, and with which sessions. */
export type Focus = Static<typeof Focus>;

/** The person's focus, `null` without one. Away and Pets read it too, from a copy of this declaration. */
export const Focusing = adhdPlugin.preference<Focus | null>("focusing", {
	version: 1,
	schema: union([Focus, nul()]),
	default: null,
});

const Pomodoro = obj({
	/** The `since` of the focus it paces. Beside another focus it only keeps the minutes the person last chose. */
	focusedAt: Time,
	/** Minutes of a round, and of the break after it. */
	work: int({ min: 1, max: 180 }),
	rest: int({ min: 1, max: 60 }),
	/** The round that goes on, or in a break the one before it. */
	round: int({ min: 1, max: 4 }),
	isBreak: bool(),
	since: Time,
	/** When the round or the break is over. */
	until: Time,
});

/** The rounds and breaks of a focus. */
export type Pomodoro = Static<typeof Pomodoro>;

/** What paces the person's focus, `null` before the first time. Away reads it too, from a copy of this declaration. */
export const Pacing = adhdPlugin.preference<Pomodoro | null>("pomodoro", {
	version: 1,
	schema: union([Pomodoro, nul()]),
	default: null,
});

/** A clock the person stopped. It goes on once the focus, round or break it belongs to begins at another moment. */
const Pause = obj({
	/** The `since` of the focus, round or break that waits. */
	since: Time,
	/** When its time would have been up. */
	until: Time,
	at: Time,
});

export const Pausing = adhdPlugin.preference<Static<typeof Pause> | null>("pause", {
	version: 1,
	schema: union([Pause, nul()]),
	default: null,
});

/** How many sessions the person wants in one focus at most. */
export const Most = adhdPlugin.preference("most-sessions", {
	version: 1,
	schema: int({ min: 1, max: 20 }),
	default: 3,
});

/** Every session, the last touched first: which ones a focus parks, and what they do meanwhile. */
export const Sessions = adhdPlugin.selection("sessions", {
	kinds: [SessionWorkspace],
	depth: "everything",
	sort: [{ by: "touchedAt", dir: "desc" }],
});

const Standing = obj({ wanted: str({ max: 1000 }), stands: str({ max: 1000 }) });

/** What the person wanted from a session, and where it stands. */
export type Standing = Static<typeof Standing>;

const Parked = obj({
	session: SessionId,
	name: str(),
	parkedAt: EpochMs,
	/** `null` until a model wrote it. */
	standing: union([Standing, nul()]),
	/** The last answer or question of the session that `standing` knows of. */
	upTo: EpochMs,
	/** The person's own words, empty without any. */
	words: str({ max: 1000 }),
});

/** A session put aside for a focus, with the note that brings the person back into it. */
export type Parked = Static<typeof Parked>;

/** The caller's parked sessions, the one parked first at the start. */
export const Parking = adhdPlugin.remote("parking", {
	version: 1,
	params: {},
	hostAddress: () => Server(),
	admission: obj({ person: PersonId }),
	state: { parked: whileFollowed(arr(Parked)) },
	methods: {
		/** Parks sessions; one that is parked already keeps its note. */
		park: method(obj({ sessions: arr(obj({ session: SessionId, name: str() }), { max: 20 }) }), nul()),
		/** Writes down where a parked session stands. */
		tell: method(obj({ session: SessionId, standing: Standing, upTo: EpochMs }), nul()),
		/** Replaces the person's own words. */
		say: method(obj({ session: SessionId, words: str({ max: 1000 }) }), nul()),
		/** Takes sessions back: their notes are gone. */
		take: method(obj({ sessions: arr(SessionId, { max: 100 }) }), nul()),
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
		/** Tells where the main chat stands; `null` when there is nothing to tell. */
		stand: method(obj({}), union([Standing, nul()])),
	},
	ticks: { send: { gives: ["sort", "recap", "stand"] } },
});

/** Tells a side chat what happened in the main chat, up to `at`. */
export const News = adhdPlugin.entry<{ readonly at: number }>("news");
