// What the facets share: where work can go, what a person sent, and the session that finds the place.
import {
	arr,
	bool,
	EpochMs,
	editor,
	int,
	lit,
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
	WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { ModelChoice } from "@earendil-works/pi-roam/v1/harness";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import { sendWorkPlugin } from "./plugin.ts";

export const TEXT_MAX = 20_000;

export const Destination = union([
	/** A new session in a place, in the folder of `repo` (`host/owner/repo`, `""`: none). */
	obj({ kind: lit("place"), workspace: WorkspaceId, repo: str({ max: 300 }) }),
	/** One that is open already. */
	obj({ kind: lit("session"), session: SessionId }),
	obj({ kind: lit("temporary") }),
]);

export type Destination = Static<typeof Destination>;

/** Why a place was picked: the text names it, a model says so in its own words, or the person did it. */
export const Reason = union([
	obj({ kind: lit("named"), name: str() }),
	obj({ kind: lit("words"), words: str() }),
	obj({ kind: lit("chosen") }),
]);

export type Reason = Static<typeof Reason>;

/** Somewhere work can go, by its names from the outside in. */
export const Option = obj({ to: Destination, name: str(), path: str(), reason: Reason });

export type Option = Static<typeof Option>;

export const TEMPORARY: Option = { to: { kind: "temporary" }, name: "", path: "", reason: { kind: "chosen" } };

/** Where a text belongs: the best first. Unless `sure`, the person picks. */
export const Found = obj({
	sure: bool(),
	options: arr(Option),
	/** Why nothing could look for the place; `""` when something did. */
	problem: str(),
});

export type Found = Static<typeof Found>;

export const Sent = obj({
	id: str(),
	text: str(),
	at: EpochMs,
	state: oneOf("finding", "asks", "sent", "failed"),
	/** Where it is, or would go. */
	to: union([Option, nul()]),
	/** The places to pick from while it asks. */
	options: arr(Option),
	session: union([SessionId, nul()]),
	/** Whether it started that session, so that it can be taken back. */
	fresh: bool(),
	problem: str(),
});

export type Sent = Static<typeof Sent>;

const Text = str({ min: 1, max: TEXT_MAX });
const SentId = str({ min: 1, max: 100 });

/** What its person sent, and where it can go. Everyone has their own. */
export const Desk = sendWorkPlugin.remote("desk", {
	version: 1,
	params: {},
	hostAddress: () => Server(),
	admission: obj({ person: PersonId }),
	state: { sent: arr(Sent) },
	methods: {
		/** The person's `Temporary`, made the first time: its page is where they send work. */
		home: method(obj({}), WorkspaceId),
		/** Everywhere the person may send work: places with their repos, then open sessions, the last used first. */
		places: method(obj({}), arr(Option)),
		find: method(obj({ text: Text }), Found),
		/** Sends `text` to `to`, or finds the place first. */
		send: method(obj({ id: SentId, text: Text, to: union([Destination, nul()]) }), nul()),
		/** Sends what asks for its place, or moves what was sent. */
		move: method(obj({ id: SentId, to: Destination }), nul()),
		/** Deletes the session it started, or forgets what was not sent; answers its text. */
		undo: method(obj({ id: SentId }), str()),
	},
});

/** Every open session: how the work that was sent stands. */
export const Sessions = sendWorkPlugin.selection("sessions", {
	kinds: [SessionWorkspace],
	depth: "everything",
	sort: [{ by: "touchedAt", dir: "desc" }],
});

export const SendView = sendWorkPlugin.view("send");

/** A person's place for sessions that are deleted, and for the one that finds places. */
export const Temporary = sendWorkPlugin.workspace("temporary", {
	leaf: false,
	make: { atLeast: editor, for: "people" },
	input: obj({}),
});

/** One question to a session's model, outside its chat. */
export const Finder = sendWorkPlugin.remote("finder", {
	version: 1,
	params: { session: SessionId },
	hostAddress: ({ session }) => Session({ session }),
	admission: obj({}),
	methods: { ask: method(obj({ system: str(), text: str() }), obj({ answer: str(), error: str() })) },
});

/** The model that finds the place; `null`: the one new sessions start with. */
export const FindsWith = sendWorkPlugin.preference<ModelChoice | null>("finds-with", {
	version: 1,
	schema: union([ModelChoice, nul()]),
	default: null,
});

export const DAY_MS = 24 * 3_600_000;

/** How long after its last message a temporary session is deleted. */
export const KeptFor = sendWorkPlugin.preference<number>("kept-for", {
	version: 1,
	schema: int({ min: 3_600_000, max: 30 * DAY_MS }),
	default: DAY_MS,
});

export const Shortcut = obj({
	/** The key, by its place on the keyboard (`KeyboardEvent.code`). */
	code: str({ min: 1, max: 30 }),
	control: bool(),
	option: bool(),
	shift: bool(),
	command: bool(),
});

export type Shortcut = Static<typeof Shortcut>;

/** What opens the box over any app of the owner's Mac; `null`: nothing does. */
export const OpensWith = sendWorkPlugin.preference<Shortcut | null>("opens-with", {
	version: 1,
	schema: union([Shortcut, nul()]),
	default: { code: "Space", control: false, option: true, shift: true, command: false },
});

/** The language dictation listens for, as in `pt-BR`; `""`: the Mac's own. */
export const Speaks = sendWorkPlugin.preference<string>("speaks", {
	version: 1,
	schema: str({ max: 40 }),
	default: "",
});

const Heard = obj({
	id: str(),
	/** The words that stay, and those that may still change. */
	text: str(),
	live: str(),
	/** How loud it was, up to 100, the newest last. */
	levels: arr(int()),
});

/** What the owner's pages know of the Mac this runs on. */
export const MacNow = obj({
	/** Whether the box can open there: `unavailable` where it couldn't be built, such as on Linux. */
	box: oneOf("starting", "ready", "unavailable"),
	/** Why the shortcut doesn't work; `""` when it does. */
	shortcut: str(),
	/** The languages it can turn into text; none: it can't listen. */
	languages: arr(str()),
	/** What it hears for a page. */
	heard: union([Heard, nul()]),
	/** The session opened from the box last, and when. */
	opened: union([obj({ session: SessionId, at: EpochMs }), nul()]),
});

export type MacNow = Static<typeof MacNow>;

/** The Mac this runs on, and its microphone. */
export const Mac = sendWorkPlugin.remote("mac", {
	version: 1,
	params: {},
	hostAddress: () => Server(),
	admission: obj({}),
	state: { now: MacNow },
	methods: {
		/** Listens until `hush` with the same id, or until the caller leaves; answers what was said. */
		talk: method(obj({ id: SentId }), str()),
		hush: method(obj({ id: SentId }), nul()),
	},
});
