// The plugin's kinds, shared by every facet: two workspace kinds with no folder of their own (Profile, Workstream),
// the things a place is made with (its Config folder, a workstream's Memory and Repos), the index of every workstream
// (one in Pi) and the agents' tool switches (one in Pi, overridable per place).
import {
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
	str,
	viewer,
} from "@earendil-works/pi-roam/v1";
import { toolSwitches } from "@earendil-works/pi-roam/v1/harness";
import { messages } from "./messages.ts";
import { placesPlugin } from "./plugin.ts";
import { CONNECTION_KINDS } from "./src/place-file.ts";

/** A folder as typed (`~/` allowed), read on Pi's server machine. */
export const FolderText = str({ max: 1000 });

/** A repo's identity, `host/owner/repo` as `repos list` names it. */
export const RepoIdentity = str({ min: 3, max: 300, pattern: "^[^/\\s]+/[^/\\s]+/[^/\\s]+$" });

export { CONNECTION_KINDS };

/** A repo kept locally for reading, not worked on, and why. */
export const RepoReference = obj({ repo: RepoIdentity, reason: str({ max: 500 }) });

/** A connection between two repos (`from` `kind` `to`), with an optional note. */
export const RepoConnection = obj({
	from: RepoIdentity,
	to: RepoIdentity,
	kind: oneOf(...CONNECTION_KINDS),
	note: str({ max: 500 }),
});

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
		fileId: opt(FileId),
	}),
});

/** What the last apply of `place.json` did: when, the items it made or changed, and what it couldn't use. */
export const ApplyReport = obj({ at: int(), applied: arr(str()), problems: arr(str()) });

/** A reference with its local folder (`""`: not on this machine). */
export const LocalReference = obj({ repo: str(), reason: str(), path: str() });

/**
 * What a config folder gives the agents' prompt: instructions, skills and, for a profile, its `place.json`'s references
 * (with their local folders) and connections, which reach every session below it.
 */
export const FolderPrompt = obj({
	references: opt(arr(LocalReference)),
	connections: opt(arr(RepoConnection)),
	instructions: str(),
	skills: arr(obj({ name: str(), description: str(), path: str(), manual: opt(bool()) })),
});

/**
 * One level of what a session below a place gets, outermost first: the place (its id, name and kind, `here` for the
 * place itself), its config folder and what the folder gives (instructions, skills, the references and connections
 * that reach the sessions below), and its `place.json` text (`""`: none).
 */
export const ConfigLayer = obj({
	workspace: str(),
	name: str(),
	kind: str(),
	here: bool(),
	folder: str(),
	instructions: str(),
	skills: arr(obj({ name: str(), description: str(), path: str(), manual: opt(bool()) })),
	references: arr(LocalReference),
	connections: arr(RepoConnection),
	placeJson: str(),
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
		/** Every level a session below the place gets, outermost first, this place last. */
		layers: method(undefined, arr(ConfigLayer)),
	},
	ticks: {
		read: { label: messages.message("tickRead"), gives: ["folder", "report", "prompt", "layers"], atLeast: viewer },
		edit: { label: messages.message("tickEdit"), gives: ["read", "setFolder", "apply"], atLeast: editor },
	},
	input: obj({ folder: FolderText }),
});

/** A workstream's memory: one Markdown text agents keep current (Claude Code style). */
export const MemoryKind = placesPlugin.thing("memory", {
	version: 1,
	make: { atLeast: editor },
	state: { text: str() },
	methods: { set: method(obj({ text: str({ max: 50_000 }) }), nul()) },
	ticks: {
		read: { label: messages.message("tickRead"), gives: ["text"], atLeast: viewer },
		edit: { label: messages.message("tickEdit"), gives: ["read", "set"], atLeast: participant },
	},
	input: obj({}),
});

/** A local repo: its identity and folder. */
export const LocalRepo = obj({ identity: str(), path: str() });

/** A repo a GitHub host offers: its identity and description. */
export const RemoteRepo = obj({ identity: str(), description: str() });

/**
 * A workstream's repos, by identity (`repos` finds or clones them), the repos it references for reading, and how they
 * connect.
 */
export const ReposKind = placesPlugin.thing("repos", {
	version: 1,
	make: { atLeast: editor },
	state: { repos: arr(str()), references: arr(RepoReference), connections: arr(RepoConnection) },
	methods: {
		add: method(obj({ repo: RepoIdentity }), nul()),
		remove: method(obj({ repo: RepoIdentity }), nul()),
		/** Adds or updates a reference, cloning its repo if it isn't local; answers its folder. */
		refer: method(obj({ repo: str({ min: 3, max: 500 }), reason: str({ max: 500 }) }), str()),
		unrefer: method(obj({ repo: RepoIdentity }), nul()),
		/** Adds a connection, or updates the note of the same `from`, `kind` and `to`. */
		connect: method(RepoConnection, nul()),
		disconnect: method(obj({ from: RepoIdentity, to: RepoIdentity, kind: oneOf(...CONNECTION_KINDS) }), nul()),
		/** Replaces the references and connections (an import). */
		setLinks: method(obj({ references: arr(RepoReference), connections: arr(RepoConnection) }), nul()),
		/** Local repos matching `query` (the first 30); every one for an empty query. */
		local: method(obj({ query: str({ max: 200 }) }), arr(LocalRepo)),
		/** The repos not cloned yet matching `query`: the person's and their orgs', on every account `gh` is signed in to. */
		remote: method(obj({ query: str({ min: 2, max: 200 }) }), arr(RemoteRepo)),
		/** Clones `repo` (a URL or identity) if it isn't local yet and adds it; answers its folder. */
		clone: method(obj({ repo: str({ min: 3, max: 500 }) }), str()),
	},
	ticks: {
		read: { label: messages.message("tickRead"), gives: ["repos", "references", "connections"], atLeast: viewer },
		edit: {
			label: messages.message("tickEdit"),
			gives: [
				"read",
				"add",
				"remove",
				"local",
				"remote",
				"clone",
				"refer",
				"unrefer",
				"connect",
				"disconnect",
				"setLinks",
			],
			atLeast: participant,
		},
	},
	input: obj({
		repos: arr(RepoIdentity),
		references: opt(arr(RepoReference)),
		connections: opt(arr(RepoConnection)),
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

/** What an import did: the places made and updated (by path), what it couldn't do, and the top place. */
export const ImportReport = obj({ workspace: str(), made: arr(str()), updated: arr(str()), problems: arr(str()) });

/** What an export wrote: each place's folder. */
export const ExportReport = obj({ folders: arr(str()) });

/**
 * Every place, read only: agents search the workstreams when a task touches work outside their own, and a place's view
 * reads it. Import makes or updates places from a folder of `place.json` files; export writes a place and the places
 * in it as one (Editor at Global).
 */
export const IndexKind = placesPlugin.thing("index", {
	version: 1,
	state: {},
	methods: {
		search: method(obj({ query: str({ min: 1, max: 200 }) }), arr(WorkstreamSummary)),
		detail: method(obj({ workstream: str() }), WorkstreamSummary),
		place: method(obj({ workspace: str() }), PlaceDetail),
		importFolder: method(obj({ folder: FolderText, parent: str() }), ImportReport),
		exportPlace: method(obj({ workspace: str(), folder: FolderText, memory: opt(bool()) }), ExportReport),
	},
	ticks: {
		read: { label: messages.message("tickRead"), gives: ["search", "detail", "place"], atLeast: viewer },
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
export const ToolsKind = placesPlugin.thing("tools", toolSwitches(TOOL_SWITCHES, "Profiles and Workstreams"));

export const PlaceView = placesPlugin.view("place");
export const MemoryView = placesPlugin.view("memory");
export const ReposView = placesPlugin.view("repos");
export const ConfigView = placesPlugin.view("config");

export type ConfigId = IdOf<typeof ConfigKind>;
export const ConfigId = str<ConfigId>();
export type MemoryId = IdOf<typeof MemoryKind>;
export const MemoryId = str<MemoryId>();
export type ReposId = IdOf<typeof ReposKind>;
export const ReposId = str<ReposId>();
export type IndexId = IdOf<typeof IndexKind>;
