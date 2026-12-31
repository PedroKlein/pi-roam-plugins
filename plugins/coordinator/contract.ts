// What the facets share: the desk that makes a session a coordinator, and the threads it keeps.
import {
	arr,
	bool,
	described,
	editor,
	type IdOf,
	int,
	method,
	nul,
	obj,
	oneOf,
	opt,
	PersonId,
	participant,
	type RequestId,
	Server,
	SessionId,
	type Static,
	str,
	union,
	viewer,
	type WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { ControlAnswer } from "@earendil-works/pi-roam/v1/sessions";
import { messages } from "./messages.ts";
import { coordinatorPlugin } from "./plugin.ts";

/** How many threads may work at once: each is a process of its own. */
export const THREADS_AT_ONCE = 4;

/** A session that reports to the coordinator: what it was given, and the repo and branch it was started on. */
export const Thread = obj({
	session: SessionId,
	task: str(),
	repo: str(),
	branch: str(),
	/** Where it works; `""` where new sessions of the place start. */
	folder: str(),
	started: bool(),
	/** Whether it waits for a person's answer. */
	asking: bool(),
});

export type Thread = Static<typeof Thread>;

export const Standing = obj({
	session: SessionId,
	name: str(),
	state: oneOf("working", "waiting for a person", "idle", "failed", "stopped", "gone"),
	task: str(),
	repo: str(),
	branch: str(),
	/** Where it works; `""` where new sessions of the place start. */
	folder: str(),
});

/** An archived thread. */
export const OnShelf = obj({
	session: SessionId,
	name: str(),
	task: str(),
	repo: str(),
	branch: str(),
	folder: str(),
});

export type OnShelf = Static<typeof OnShelf>;

export const Start = {
	name: described(str({ min: 1, max: 100 }), "What it is for, in a few words."),
	task: described(
		str({ min: 1, max: 50_000 }),
		"The whole task for an agent that knows nothing of this chat: what to do, where, what counts as done, and what " +
			"the person said about it in their own words.",
	),
	repo: opt(
		described(
			str({ min: 1, max: 300 }),
			"The repo it changes, by name or `host/owner/name`. It gets a new worktree of it. Omit for work without a repo.",
		),
	),
	branch: opt(described(str({ min: 1, max: 200 }), "The new worktree's branch. Omit to name it after the thread.")),
	folder: opt(described(str({ min: 1, max: 1000 }), "An existing folder to work in, instead of a repo.")),
};

const call = str({ min: 1, max: 200 });

/** Makes the session it lives in a coordinator. The page finds a place's coordinators by it. */
export const Desk = coordinatorPlugin.thing("desk", {
	version: 1,
	make: { atLeast: editor, for: "people" },
	state: { threads: arr(Thread) },
	methods: {
		start: method(obj({ ...Start, call }), Thread),
		tell: method(obj({ session: SessionId, message: str({ min: 1, max: 50_000 }), call }), nul()),
		stop: method(obj({ session: SessionId }), obj({ stopped: bool() })),
		look: method(obj({}), arr(Standing)),
		answers: method(obj({ session: SessionId, entries: int({ min: 1, max: 100 }) }), ControlAnswer),
		follow: method(obj({ session: SessionId }), nul()),
		unfollow: method(obj({ session: SessionId }), nul()),
	},
	ticks: {
		read: { label: messages.message("tickRead"), gives: ["threads"], atLeast: viewer },
		manage: {
			label: messages.message("tickManage"),
			gives: ["read", "follow", "unfollow"],
			atLeast: participant,
		},
		coordinate: {
			label: messages.message("tickCoordinate"),
			for: "agents",
			gives: ["read", "start", "tell", "stop", "look", "answers"],
			atLeast: participant,
		},
	},
	input: obj({}),
});

export type DeskId = IdOf<typeof Desk>;
export const DeskId = str<DeskId>();

/** Every coordinator below a place, its nested places' too. */
export const Desks = coordinatorPlugin.selection("desks", {
	kinds: [Desk],
	depth: "everything",
	sort: [{ by: "madeAt", dir: "asc" }],
});

/** What giving a thread more to do came to. */
export const Told = obj({ name: str(), broughtBack: bool() });

export type Told = Static<typeof Told>;

export const Archived = obj({ names: arr(str()) });

export type Archived = Static<typeof Archived>;

/** A coordinator's threads that are archived, for its worker. */
export const Shelf = coordinatorPlugin.remote("shelf", {
	version: 1,
	params: { session: SessionId },
	hostAddress: () => Server(),
	admission: obj({}),
	state: {},
	methods: {
		/** `said`: a person's words that the work is fine, needed for one with work that isn't merged. */
		archive: method(obj({ sessions: arr(SessionId), said: str() }), Archived),
		/** Changes nothing for one that isn't archived. */
		bringBack: method(obj({ session: SessionId }), Told),
		archived: method(obj({}), arr(OnShelf)),
	},
});

/** What the page asks of a place's coordinator. */
export const PlaceCoordinator = coordinatorPlugin.remote("place-coordinator", {
	version: 1,
	params: { place: str<WorkspaceId>() },
	hostAddress: () => Server(),
	admission: obj({}),
	state: {},
	methods: {
		/** The one that was archived last. */
		archived: method(obj({}), union([obj({ session: SessionId, name: str(), archivedAt: int() }), nul()])),
	},
});

/** How a thread's run ended. */
export type Outcome = "answered" | "asks" | "failed" | "stopped";

export type ReportData = Readonly<{ session: SessionId; outcome: Outcome; answer: string }>;

/** A thread's report in the coordinator's chat, as the page draws it; the agent reads a text of its own. */
export const Report = coordinatorPlugin.entry<ReportData>("report");

const Text = str({ min: 1, max: 20_000 });
const Reader = obj({ person: PersonId, name: str() });

/** Someone who can read a coordinator's chat. */
export type Reader = Static<typeof Reader>;

const Letter = obj({
	to: SessionId,
	/** What people call the other coordinator's place, and this one's. */
	toName: str(),
	fromName: str(),
	text: Text,
	/** The message this answers, `""` for a new one. */
	answers: str(),
	readers: arr(Reader),
	/** The readers there who can't open the coordinator it comes from. */
	outsiders: arr(Reader),
});

/** What a coordinator wants to write to another one. */
export type Letter = Static<typeof Letter>;

const LetterAnswer = obj({ text: Text });

export type LetterAnswer = Static<typeof LetterAnswer>;

/** Asks people here whether a message may leave; it goes with the text they answer. */
export const SendLetter = coordinatorPlugin.request("letter", {
	version: 1,
	input: Letter,
	answer: LetterAnswer,
	answeredBy: { atLeast: participant },
	raisedBy: "agents",
	workerRaise: true,
	// The plugin's waiting task sends it and notes that in the chat.
	notice: false,
	title: messages.message("letterTitle"),
	describe: ({ answers, toName }) => `${answers === "" ? "Message" : "Answer"} to the coordinator of ${toName}`,
});

/** A coordinator this one may write to. */
export const Known = obj({ coordinator: SessionId, place: str(), name: str() });

const Delivered = obj({
	state: oneOf("sent", "declined", "failed"),
	to: str(),
	by: str(),
	text: str(),
	why: str(),
});

/** What became of a message once people here had their say. */
export type Delivered = Static<typeof Delivered>;

/** What coordinators write to each other, for the worker of the one that writes. */
export const Post = coordinatorPlugin.remote("post", {
	version: 1,
	params: { session: SessionId },
	hostAddress: () => Server(),
	admission: obj({}),
	state: {},
	methods: {
		known: method(obj({}), arr(Known)),
		write: method(obj({ to: str(), text: Text }), Letter),
		/** An answer goes at once, unless someone there can't open this coordinator: then people here are asked. */
		answer: method(obj({ message: str(), text: Text }), union([Letter, nul()])),
		deliver: method(obj({ request: str<RequestId>(), letter: Letter }), Delivered),
	},
});

export type ArrivedData = Readonly<{ text: string }>;

/** What another coordinator wrote, as the page draws it. */
export const Arrived = coordinatorPlugin.entry<ArrivedData>("arrived");

export type PostedData = Readonly<{ state: Delivered["state"]; to: string; answer: boolean; why: string }>;

/** What became of a message this coordinator wrote. */
export const Posted = coordinatorPlugin.entry<PostedData>("posted");
