// The two kinds of machine: a sandbox as people describe and pick it, and the box a session gets from it.
import {
	arr,
	bool,
	editor,
	type IdOf,
	int,
	method,
	num,
	obj,
	oneOf,
	type Static,
	str,
	viewer,
} from "@earendil-works/pi-roam/v1";
import { Machine } from "@earendil-works/pi-roam/v1/environments";
import { messages } from "./messages.ts";
import { sandboxesPlugin } from "./plugin.ts";

export const Making = obj({
	/** Has to have a shell and git. */
	image: str({ min: 1, max: 300, pattern: "^[A-Za-z0-9][A-Za-z0-9._/:@-]*$" }),
	/** A shell script, run once as root when the image is prepared. */
	setup: str({ max: 64 * 1024 }),
	/** A shell script, run as root each time a container starts, once the code is there: a database, a server. */
	start: str({ max: 64 * 1024 }),
	/** Files that git ignores and a session gets too, by their path in the repository. */
	also: arr(str({ min: 1, max: 1000 }), { max: 100 }),
	cpus: num({ min: 0.5, max: 256 }),
	memoryGb: num({ min: 0.5, max: 4096 }),
	stopMinutes: int({ min: 1, max: 10_080 }),
	/** Sessions can start on a copy of any repository of This device; else each starts empty. */
	copies: bool(),
	/** What a session made comes back as a branch each time its container stops, without anyone asking. */
	returns: bool(),
	/** Whoever works in a session may bring its work back, also without access to This device. */
	anyone: bool(),
});

/** What a sandbox is made of. */
export type Making = Static<typeof Making>;

export const FIRST_MAKING: Making = {
	image: "node:24",
	setup: "",
	start: "",
	also: [],
	cpus: 2,
	memoryGb: 4,
	stopMinutes: 30,
	copies: true,
	returns: false,
	anyone: false,
};

/** What people pick as the machine of a session, which then works in a box of its own. Its folders are This device's. */
export const Sandbox = sandboxesPlugin.thing("sandbox", {
	implements: Machine,
	version: 1,
	make: { atLeast: editor, for: "people" },
	state: { making: Making },
	methods: {
		setMaking: method(Making),
		/** Prepares the image of a making, so that a session needn't wait for it. Throws what Docker or the setup said. */
		prepare: method(Making),
	},
	ticks: {
		see: { label: messages.message("tickSee"), gives: ["making"], atLeast: viewer, for: "people" },
		edit: {
			label: messages.message("tickEdit"),
			gives: ["see", "setMaking", "prepare"],
			atLeast: editor,
			for: "people",
		},
	},
	input: Making,
	seed: { name: "Sandbox", input: FIRST_MAKING },
});

export type SandboxId = IdOf<typeof Sandbox>;

export const Now = obj({
	/** The sandbox it was made from. */
	name: str(),
	making: Making,
	/** `making` until its files are there the first time; `failed` says why in `problem`, and the next try can work. */
	state: oneOf("making", "failed", "running", "stopped"),
	problem: str(),
	/** The folder of This device its code came from; empty without one. */
	source: str(),
	/** The branch there that has what was brought back last; empty before. */
	branch: str(),
});

/** A session's box as it is now. */
export type Now = Static<typeof Now>;

export const Change = obj({
	how: oneOf("added", "changed", "deleted"),
	path: str(),
	/** Lines; -1 for a file that isn't text. */
	added: int(),
	removed: int(),
});

/** A file that differs from what was brought in, or back last. */
export type Change = Static<typeof Change>;

export const Seen = obj({ commits: int(), files: arr(Change), more: int() });

/** What a box has that This device doesn't. */
export type Seen = Static<typeof Seen>;

/** What another plugin adds to a running box. */
export const PartNow = obj({
	name: str(),
	/** Why its last call failed; empty when it worked. */
	problem: str(),
	/** When it worked last, for one that fails now; 0 when it works, or never did. */
	workedAt: int(),
});

export type PartNow = Static<typeof PartNow>;

/** The machine of one session, kept in that session and made by the server alone. */
export const Box = sandboxesPlugin.thing("box", {
	implements: Machine,
	version: 1,
	state: { now: Now, parts: arr(PartNow) },
	methods: {
		look: method(obj({}), Seen),
		/** Puts what `look` tells of on a branch of the folder it came from. */
		bringBack: method(obj({}), obj({ branch: str() })),
		/** Starts it unless it runs; the command that runs what follows it inside. Only for the session's own agents. */
		ready: method(obj({}), obj({ inside: arr(str()) })),
	},
	ticks: {
		see: { label: messages.message("tickSee"), gives: ["now", "parts", "look"], atLeast: viewer, for: "people" },
		bring: { label: messages.message("tickBring"), gives: ["see", "bringBack"], atLeast: editor, for: "people" },
		reach: { label: messages.message("tickReach"), gives: ["ready"], atLeast: viewer, for: "agents" },
	},
	input: obj({}),
});

export type BoxId = IdOf<typeof Box>;
