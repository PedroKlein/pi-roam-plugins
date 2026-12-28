// What the facets share: the repos other repos read, the notes on them, and what a session is told.
import {
	arr,
	bool,
	editor,
	type IdOf,
	method,
	nul,
	obj,
	oneOf,
	opt,
	participant,
	type Static,
	str,
	viewer,
} from "@earendil-works/pi-roam/v1";
import { MachineId } from "@earendil-works/pi-roam/v1/environments";
import { messages } from "./messages.ts";
import { reposPlugin } from "./plugin.ts";

/** A repo as `host/owner/repo`. */
export const RepoIdentity = str({ min: 5, max: 300, pattern: "^[^/@:\\s]+\\.[^/@:\\s]+/[^/\\s]+/[^/\\s]+$" });

/** A repo URL or `host/owner/repo`. */
export const RepoText = str({ min: 5, max: 500 });

export const Version = str({ min: 1, max: 100, pattern: "^[A-Za-z0-9@][^\\s]*$" });

export const Reason = str({ min: 1, max: 300 });

export const PackageName = str({ min: 1, max: 214, pattern: "^\\S+$" });

export const NoteText = str({ min: 1, max: 600 });

export const Read = obj({
	/** The repo that reads. */
	by: RepoIdentity,
	/** The repo it reads. */
	repo: RepoIdentity,
	/** The tag or commit it is read at; its default branch without. */
	version: opt(Version),
	reason: Reason,
	/** What `by` names it in a package.json, to tell which version it uses. */
	package: opt(PackageName),
});

/** One repo that another reads. */
export type Read = Static<typeof Read>;

export const Note = obj({
	id: str({ min: 1, max: 40 }),
	repo: RepoIdentity,
	text: NoteText,
	/** The day it was written, as `2026-12-26`. */
	on: str({ pattern: "^\\d{4}-\\d{2}-\\d{2}$" }),
	version: opt(Version),
});

/** What an agent learned about a repo that is read. */
export type Note = Static<typeof Note>;

export const Reads = arr(Read, { max: 1000 });

export const Notes = arr(Note, { max: 5000 });

const Listed = obj({
	read: Read,
	notes: Notes,
	/** Its folder; `""` when it isn't on this machine. */
	path: str(),
	/** The version `by` names, when it isn't the one read. */
	uses: opt(str()),
	/** Whether it is in the file the repo keeps its list in. */
	inFile: bool(),
	/** Stays in Roam: naming it in the file of a public repo would publish it. */
	unpublished: bool(),
});

/** A repo that is read, as it stands on this machine. */
export type Listed = Static<typeof Listed>;

const ListFile = obj({
	path: str(),
	committed: bool(),
	/** Why it can't be used. */
	problem: opt(str()),
});

const Reader = obj({ by: str(), file: opt(ListFile), reads: arr(Listed) });

/** What one repo reads; with `file` when it keeps the list itself. */
export type Reader = Static<typeof Reader>;

const Move = obj({
	/** The file as it would be written. */
	text: str(),
	stays: arr(RepoIdentity),
	visibility: oneOf("public", "private", "unknown"),
});

/** What moving a repo's list into the repo would do. */
export type Move = Static<typeof Move>;

const Found = obj({ path: str(), lines: arr(str()), more: bool() });

/** Lines of a repo's code that match a search. */
export type Found = Static<typeof Found>;

export const Folder = str({ min: 1, max: 1000 });

/** The checkout a session works in, whose own file counts before the one in the repo's default folder. */
const At = opt(Folder);

const ReadKey = obj({ by: RepoIdentity, repo: RepoIdentity, at: At });

const ByRepo = obj({ by: RepoIdentity });

const FileSeen = obj({ by: RepoIdentity, seen: str() });

/** The read-only repos of a place's repos. */
export const ReadsKind = reposPlugin.thing("reads", {
	version: 3,
	make: { atLeast: editor },
	state: {
		reads: Reads,
		notes: Notes,
		/** The repos that keep their list in a file, with a mark that changes when the file here does. */
		listFiles: arr(FileSeen),
	},
	methods: {
		/** Gets `repo` at `version` onto this machine and adds it to what `by` reads, or replaces how `by` reads it. */
		add: method(
			obj({
				by: RepoText,
				repo: RepoText,
				version: opt(Version),
				reason: Reason,
				package: opt(PackageName),
				at: At,
			}),
			obj({ read: Read, path: str(), file: opt(str()) }),
		),
		/** Adds what `by` reads, or replaces how it reads it, for a caller who got the repo onto a machine of their own. */
		record: method(Read, nul()),
		/** Whether the caller's folders on `machine` are ones the plugin reads: only This device's, with Use on it. */
		reaches: method(obj({ machine: MachineId }), bool()),
		remove: method(ReadKey, nul()),
		note: method(
			obj({ repo: RepoIdentity, by: opt(RepoIdentity), text: NoteText, replaces: opt(str()), at: At }),
			nul(),
		),
		forget: method(obj({ note: str(), by: opt(RepoIdentity) }), nul()),
		check: method(obj({}), arr(Reader)),
		/** What `by` reads, else the repo `at` is a checkout of (`by` is `""` for none). */
		told: method(obj({ at: At, by: opt(RepoIdentity) }), Reader),
		search: method(
			obj({ repo: RepoIdentity, by: opt(RepoIdentity), text: str({ min: 1, max: 300 }), at: At }),
			Found,
		),
		/** What `keep` would write. */
		preview: method(ByRepo, Move),
		/** Moves what `by` reads into its `.roam/repos.json`, which is its list from then on. */
		keep: method(ByRepo, nul()),
		/** Moves it back here and deletes the file. */
		unkeep: method(ByRepo, nul()),
		/** Writes `repos.json` into `folder`; answers its path. */
		save: method(obj({ folder: Folder }), str()),
		/** Adds what the `repos.json` in `folder` holds. */
		load: method(obj({ folder: Folder }), nul()),
	},
	ticks: {
		read: { label: messages.message("tickRead"), gives: ["reads", "notes", "listFiles", "check"], atLeast: viewer },
		edit: {
			label: messages.message("tickEdit"),
			gives: ["read", "remove", "note", "forget", "told", "search", "reaches"],
			atLeast: participant,
		},
		get: {
			label: messages.message("tickGet"),
			gives: ["edit", "add", "record"],
			atLeast: { people: editor, agents: participant },
		},
		files: {
			label: messages.message("tickFiles"),
			for: "people",
			gives: ["get", "preview", "keep", "unkeep", "save", "load"],
			atLeast: editor,
		},
	},
});

export type ReadsId = IdOf<typeof ReadsKind>;

export const ReadsView = reposPlugin.view("reads");
