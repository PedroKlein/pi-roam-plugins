// The plugin's kinds, shared by every facet: two workspace kinds with no folder of their own (Profile, Workstream),
// the things a place is made with (its Config folder, a workstream's Memory and Repos), the index of every workstream
// (one in Pi) and the agents' tool switches (one in Pi, overridable per place).
import {
	admin,
	arr,
	bool,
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
	str,
	viewer,
} from "@earendil-works/pi-roam/v1";
import { toolSwitches } from "@earendil-works/pi-roam/v1/harness";
import { messages } from "./messages.ts";
import { placesPlugin } from "./plugin.ts";
import { CONNECTION_KINDS, WEB_ADDRESS } from "./src/place-file.ts";

/** A folder as typed (`~/` allowed), read on Pi's server machine. */
export const FolderText = str({ max: 1000 });

/** A repo's identity, `host/owner/repo` as `repos list` names it. */
export const RepoIdentity = str({ min: 3, max: 300, pattern: "^[^/\\s]+/[^/\\s]+/[^/\\s]+$" });

export { CONNECTION_KINDS };

/** A repo kept locally for reading, not worked on, and why. */
export const RepoReference = obj({ repo: RepoIdentity, reason: str({ max: 500 }) });

/** A page's address. */
export const PageUrl = str({ min: 8, max: 2000, pattern: WEB_ADDRESS.source });

/** A page the work needs (a ticket project, a wiki page, a dashboard), why, and the repo it is about, if only one. */
export const LinkReference = obj({
	url: PageUrl,
	name: str({ min: 1, max: 100 }),
	reason: str({ max: 500 }),
	repo: opt(RepoIdentity),
});

/** A connection between two repos (`from` `kind` `to`), with an optional note. */
export const RepoConnection = obj({
	from: RepoIdentity,
	to: RepoIdentity,
	kind: oneOf(...CONNECTION_KINDS),
	note: str({ max: 500 }),
});

/** Another workstream (its workspace id) this one reads, and why. */
export const WorkstreamLink = obj({ workstream: str({ min: 1, max: 100 }), reason: str({ max: 500 }) });

/** A place's stable id in `place.json`: an import again updates the place instead of making another. */
export const FileId = str({ min: 1, max: 100, pattern: "^[\\w.-]+$" });

/** A Profile: a context (Work, Quick…) whose config reaches every session below it. */
export const Profile = placesPlugin.workspace("profile", {
	leaf: false,
	make: { atLeast: editor },
	input: obj({ configFolder: opt(FolderText), instructions: opt(str()), fileId: opt(FileId) }),
});

/** A Workstream: a logical grouping of work with its own memory and repos, inside a Profile or another Workstream. */
export const Workstream = placesPlugin.workspace("workstream", {
	leaf: false,
	make: { atLeast: editor },
	input: obj({
		configFolder: opt(FolderText),
		instructions: opt(str()),
		repos: opt(arr(RepoIdentity)),
		references: opt(arr(RepoReference)),
		connections: opt(arr(RepoConnection)),
		links: opt(arr(LinkReference)),
		fileId: opt(FileId),
	}),
});

/** What the last apply of `place.json` did: when, the items it made or changed, and what it couldn't use. */
export const ApplyReport = obj({ at: int(), applied: arr(str()), problems: arr(str()) });

/** A reference with its local folder (`""`: not on this machine). */
export const LocalReference = obj({ repo: str(), reason: str(), path: str() });

/**
 * What a config folder gives the agents' prompt: instructions, skills and, for a profile, its `place.json`'s references
 * (with their local folders and links) and connections, which reach every session below it.
 */
export const FolderPrompt = obj({
	references: opt(arr(LocalReference)),
	links: opt(arr(LinkReference)),
	connections: opt(arr(RepoConnection)),
	instructions: str(),
	skills: arr(obj({ name: str(), description: str(), path: str() })),
});

/**
 * One level of what a session below a place gets, outermost first: the place (its id, name and kind, `here` for the
 * place itself) and what its config folder gives (instructions, skills, the references and connections that reach the
 * sessions below).
 */
export const ConfigLayer = obj({
	workspace: str(),
	name: str(),
	kind: str(),
	here: bool(),
	instructions: str(),
	skills: arr(obj({ name: str(), description: str(), path: str() })),
	references: arr(RepoReference),
	links: arr(LinkReference),
	connections: arr(RepoConnection),
});

/**
 * A place's config folder (made with the place, fixed): its `instructions.md` and `skills/` reach the prompt of every
 * session below; its `place.json` makes Roam's own items at the place (MCP servers, prompt switches).
 */
export const ConfigKind = placesPlugin.thing("config", {
	version: 1,
	make: { atLeast: editor },
	state: { folder: str(), report: ApplyReport },
	methods: {
		setFolder: method(obj({ folder: FolderText }), nul()),
		/** Reads `place.json` again and makes the place's items match it. */
		apply: method(undefined, ApplyReport),
		/** What the folder gives the agents' prompt: `instructions.md` and the skills in `skills/`. */
		prompt: method(undefined, FolderPrompt),
	},
	ticks: {
		read: { label: messages.message("tickRead"), gives: ["folder", "report", "prompt"], atLeast: viewer },
		edit: { label: messages.message("tickEdit"), gives: ["read", "setFolder", "apply"], atLeast: editor },
	},
	input: obj({ folder: FolderText }),
});

/** The longest memory, in characters. */
export const MEMORY_MAX = 50_000;

/** A memory's text as people type in it together (`live`, `liveOpen`, `liveEdit`, `liveSelect`, `liveCursors`). */
export const MemoryText = placesPlugin.text("live");

/** A workstream's memory: one Markdown text agents keep current (Claude Code style). */
// Version 2 added the shared text and `base`: a page or worker still on version 1 waits until it reloads.
export const MemoryKind = placesPlugin.thing("memory", {
	version: 2,
	make: { atLeast: editor },
	state: { text: str(), ...MemoryText.state },
	methods: {
		...MemoryText.methods,
		/** Rewrites the memory. With `base`, the text `text` was made from, what others changed since stays. */
		set: method(obj({ text: str({ max: MEMORY_MAX }), base: opt(str({ max: MEMORY_MAX })) }), nul()),
	},
	events: { ...MemoryText.events },
	ticks: {
		read: { label: messages.message("tickRead"), gives: ["text", ...MemoryText.reads], atLeast: viewer },
		edit: { label: messages.message("tickEdit"), gives: ["read", "set", ...MemoryText.writes], atLeast: participant },
	},
	input: obj({}),
});

/** A local repo: its identity and folder. */
export const LocalRepo = obj({ identity: str(), path: str() });

/** A repo a GitHub host offers: its identity and description. */
export const RemoteRepo = obj({ identity: str(), description: str() });

/** What a plugin offers to add (`source`: its name for them), or why it can't be searched now (`""`: it can). */
export const OfferedRepos = obj({ source: str(), repos: arr(RemoteRepo), problem: str() });

/**
 * A workstream's repos, by identity (`repos` finds or clones them), the repos and pages it references for reading, and
 * how the repos connect.
 */
// Version 2 moved what reaches this machine and the owner's GitHub accounts from `edit` to `find`; version 3 added the
// workstreams it references, version 4 the links, version 5 what other plugins offer (and `add` and `remove` in `find`).
export const ReposKind = placesPlugin.thing("repos", {
	version: 5,
	make: { atLeast: editor },
	state: {
		repos: arr(str()),
		references: arr(RepoReference),
		connections: arr(RepoConnection),
		workstreams: arr(WorkstreamLink),
		links: arr(LinkReference),
	},
	methods: {
		add: method(obj({ repo: RepoIdentity }), nul()),
		remove: method(obj({ repo: RepoIdentity }), nul()),
		/** Adds or updates a reference, cloning its repo if it isn't local; answers its folder. */
		refer: method(obj({ repo: str({ min: 3, max: 500 }), reason: str({ max: 500 }) }), str()),
		unrefer: method(obj({ repo: RepoIdentity }), nul()),
		/** Adds another workstream to read, or updates its reason. */
		referWorkstream: method(WorkstreamLink, nul()),
		unreferWorkstream: method(obj({ workstream: str({ min: 1, max: 100 }) }), nul()),
		/** Adds a page to read, or updates the name and reason of the one at the same address. */
		referLink: method(LinkReference, nul()),
		unreferLink: method(obj({ url: PageUrl }), nul()),
		/** Adds a connection, or updates the note of the same `from`, `kind` and `to`. */
		connect: method(RepoConnection, nul()),
		disconnect: method(obj({ from: RepoIdentity, to: RepoIdentity, kind: oneOf(...CONNECTION_KINDS) }), nul()),
		/** Replaces the references and connections (an import). */
		setLinks: method(obj({ references: arr(RepoReference), connections: arr(RepoConnection) }), nul()),
		/** Local repos matching `query` (the first 30); every one for an empty query. */
		local: method(obj({ query: str({ max: 200 }) }), arr(LocalRepo)),
		/** The repos not cloned yet matching `query`: the person's and their orgs', on every account `gh` is signed in to. */
		remote: method(obj({ query: str({ min: 2, max: 200 }) }), arr(RemoteRepo)),
		/** What other plugins offer for `query` (the first 30 of each), and whether the person may reach this machine. */
		offered: method(obj({ query: str({ max: 200 }) }), obj({ device: bool(), sources: arr(OfferedRepos) })),
		/** Clones `repo` (a URL or identity) if it isn't local yet and adds it; answers its folder. */
		clone: method(obj({ repo: str({ min: 3, max: 500 }) }), str()),
	},
	ticks: {
		read: {
			label: messages.message("tickRead"),
			gives: ["repos", "references", "connections", "workstreams", "links"],
			atLeast: viewer,
		},
		edit: {
			label: messages.message("tickEdit"),
			gives: [
				"read",
				"unrefer",
				"referWorkstream",
				"unreferWorkstream",
				"referLink",
				"unreferLink",
				"connect",
				"disconnect",
				"setLinks",
			],
			atLeast: participant,
		},
		find: {
			label: messages.message("tickFind"),
			gives: ["edit", "add", "remove", "local", "remote", "offered", "clone", "refer"],
			atLeast: { people: editor, agents: participant },
		},
	},
	input: obj({
		repos: arr(RepoIdentity),
		references: opt(arr(RepoReference)),
		connections: opt(arr(RepoConnection)),
		links: opt(arr(LinkReference)),
	}),
});

/** A workstream as the index answers it. */
export const WorkstreamSummary = obj({
	workstream: str(),
	name: str(),
	path: str(),
	repos: arr(str()),
	memory: str(),
	configFolder: str(),
});

/**
 * A workstream next to another: one it sits inside, one inside it, or one it references (`reason`), with its repos,
 * references, links and connections.
 */
export const Neighbour = obj({
	workstream: str(),
	name: str(),
	path: str(),
	repos: arr(str()),
	references: arr(RepoReference),
	connections: arr(RepoConnection),
	links: arr(LinkReference),
	reason: str(),
});

/**
 * The workstreams around one: those it sits inside (outermost first), those inside it, those it references, and any
 * other whose repos connect with its own or that references it (`connections`: only those joining the two).
 */
export const Around = obj({
	outer: arr(Neighbour),
	inner: arr(Neighbour),
	referenced: arr(Neighbour),
	connected: arr(Neighbour),
});

/** A profile or workstream among all, with what connects it to others: its repos, connections and references. */
export const PlaceNode = obj({
	workspace: str(),
	kind: str(),
	parent: str(),
	name: str(),
	repos: arr(str()),
	connections: arr(RepoConnection),
	workstreams: arr(WorkstreamLink),
});

/** A place as its view reads it: kind, path, `place.json` id and the things it was made with (`""`: none). */
export const PlaceDetail = obj({
	kind: str(),
	path: str(),
	fileId: str(),
	configFolder: str(),
	config: str(),
	memory: str(),
	repos: str(),
});

/**
 * Whether Participants may start sessions at a place, whether that is said at one above it (`from`: its name, `""` when
 * the caller can't see it), and the sandbox of the session defaults, the only machine they start on (`""`: none).
 */
export const StartRules = obj({ participants: bool(), above: bool(), from: str(), sandbox: str() });

/** What an import did: the places made and updated (by path), what it couldn't do, and the top place. */
export const ImportReport = obj({ workspace: str(), made: arr(str()), updated: arr(str()), problems: arr(str()) });

/** What an export wrote: each place's folder. */
export const ExportReport = obj({ folders: arr(str()) });

/**
 * Every place, read only: agents search the workstreams when a task touches work outside their own, and a place's view
 * reads it. Import makes or updates places from a folder of `place.json` files; export writes a place and the places
 * in it as one (Editor at Global).
 */
// Version 2 added `around`; version 3 asks it by the workstream's Repos thing (a session holds it from its own place);
// version 4 added `graph` and what `around` answers as `connected`, version 5 the links `around` and `layers` answer,
// version 6 sessions started by Participants.
export const IndexKind = placesPlugin.thing("index", {
	version: 6,
	state: {},
	methods: {
		search: method(obj({ query: str({ min: 1, max: 200 }) }), arr(WorkstreamSummary)),
		detail: method(obj({ workstream: str() }), WorkstreamSummary),
		/** The workstreams around the one `repos` (its Repos thing) belongs to, those the caller may see. */
		around: method(obj({ repos: str() }), Around),
		/** Every place the caller may see, for the lists and maps of how workstreams connect. */
		graph: method(obj({}), arr(PlaceNode)),
		place: method(obj({ workspace: str() }), PlaceDetail),
		/** Every level a session below the place gets, outermost first, this place last if it has a config folder. */
		layers: method(obj({ workspace: str() }), arr(ConfigLayer)),
		/** Who may start sessions in the place this is opened from. */
		startRules: method(obj({}), StartRules),
		/** Lets Participants start sessions in that place and those in it, or no longer. Needs `people`. */
		letParticipants: method(obj({ on: bool() }), nul()),
		/** Starts a session for a Participant of that workstream, in the first of `repos` the sandbox has, if any. */
		startSession: method(obj({ repos: arr(RepoIdentity, { max: 50 }) }), obj({ session: SessionId })),
		importFolder: method(obj({ folder: FolderText, parent: str() }), ImportReport),
		exportPlace: method(obj({ workspace: str(), folder: FolderText, memory: opt(bool()) }), ExportReport),
	},
	ticks: {
		read: {
			label: messages.message("tickRead"),
			gives: ["search", "detail", "around", "graph", "place", "layers", "startRules"],
			atLeast: viewer,
		},
		start: {
			label: messages.message("tickStart"),
			for: "people",
			gives: ["read", "startSession", "letParticipants"],
			atLeast: participant,
		},
		// What `letParticipants` asks for. `here`, or an Admin of only that place would count as a Participant: the index
		// comes from Pi.
		people: { label: messages.message("tickPeople"), for: "people", atLeast: admin, here: true },
		files: { label: messages.message("tickFiles"), gives: ["read", "importFolder", "exportPlace"], atLeast: editor },
	},
	seed: { name: "Workstreams index", input: {} },
});

/** The agents' tools, one switch each: the last part of each tool's name. */
export const TOOL_SWITCHES = [
	"search",
	"read",
	"remember",
	"track",
	"untrack",
	"reference",
	"unreference",
	"connect",
	"disconnect",
	"import",
	"export",
] as const;

/** The agents' tools (`pedroklein__places__tools__<switch>`), switchable per place. */
// Version 2 has more switches: a page or worker still on version 1 waits until it reloads.
export const ToolsKind = placesPlugin.thing("tools", {
	...toolSwitches(TOOL_SWITCHES, "Profiles and Workstreams"),
	version: 2,
});

export const PlaceView = placesPlugin.view("place");

export type ConfigId = IdOf<typeof ConfigKind>;
export const ConfigId = str<ConfigId>();
export type MemoryId = IdOf<typeof MemoryKind>;
export const MemoryId = str<MemoryId>();
export type ReposId = IdOf<typeof ReposKind>;
export const ReposId = str<ReposId>();
export type IndexId = IdOf<typeof IndexKind>;
