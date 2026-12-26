// What the facets share: a session's side chats and notes and the todo list across sessions, as one person sees them,
// and the entry that tells a side chat what happened in the main chat.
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

/** Whom a note is for: Pi, as a message to send later, or the person alone. */
export const Whom = oneOf("pi", "me");

const Note = obj({ id: str(), whom: Whom, parts: arr(SendPart), keptAt: EpochMs });

/** A note a person keeps in a session. */
export type Note = Static<typeof Note>;

/** The caller's own notes of a session, the oldest first. */
export const Notes = adhdPlugin.remote("notes", {
	version: 1,
	params: { session: SessionId },
	hostAddress: ({ session }) => Session({ session }),
	admission: obj({}),
	state: { notes: whileFollowed(arr(Note)) },
	methods: {
		keep: method(obj({ whom: Whom, parts: arr(SendPart, { min: 1, max: 1000 }) }), obj({ id: str() })),
		turn: method(obj({ id: str(), whom: Whom }), nul()),
		remove: method(obj({ id: str() }), nul()),
	},
	ticks: { send: { gives: ["notes", "keep", "turn", "remove"] } },
});

const From = obj({ session: SessionId, name: str() });

const Todo = obj({
	id: str(),
	text: str(),
	/** The session it came from, by the name it had. */
	from: union([From, nul()]),
	/** The one being done now: at most one. */
	now: bool(),
	addedAt: EpochMs,
	doneAt: union([EpochMs, nul()]),
});

/** One thing to do. */
export type Todo = Static<typeof Todo>;

const WhichTodo = obj({ id: str({ min: 1, max: 100 }) });

/** The caller's own todo list, across sessions: the open ones, and those done in the last week. */
export const Todos = adhdPlugin.remote("todos", {
	version: 1,
	params: {},
	hostAddress: () => Server(),
	admission: obj({ person: PersonId }),
	state: { todos: whileFollowed(arr(Todo)) },
	methods: {
		/** Adds one; the same `id` again changes nothing. */
		add: method(
			obj({ id: str({ min: 1, max: 100 }), text: str({ min: 1, max: 10_000 }), from: union([From, nul()]) }),
			nul(),
		),
		/** Makes one the one being done now, or none. */
		focus: method(obj({ id: union([str(), nul()]) }), nul()),
		finish: method(obj({ id: str(), done: bool() }), nul()),
		remove: method(WhichTodo, nul()),
	},
});

/** Tells a side chat what happened in the main chat, up to `at`. */
export const News = adhdPlugin.entry<{ readonly at: number }>("news");
