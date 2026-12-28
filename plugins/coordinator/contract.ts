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
	participant,
	SessionId,
	type Static,
	str,
	viewer,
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

/** How a thread's run ended. */
export type Outcome = "answered" | "asks" | "failed" | "stopped";

export type ReportData = Readonly<{ session: SessionId; outcome: Outcome; answer: string }>;

/** A thread's report in the coordinator's chat, as the page draws it; the agent reads a text of its own. */
export const Report = coordinatorPlugin.entry<ReportData>("report");
