// What the facets share: the repos other repos read, the notes on them, and what a session is told.
import {
	arr,
	bool,
	editor,
	type IdOf,
	method,
	nul,
	obj,
	opt,
	participant,
	type Static,
	str,
	viewer,
} from "@earendil-works/pi-roam/v1";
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

const Checked = obj({
	by: RepoIdentity,
	repo: RepoIdentity,
	/** Its folder; `""` when it isn't on this machine. */
	path: str(),
	/** The version `by` names, when it isn't the one read. */
	uses: opt(str()),
});

/** Where a repo that is read lives here, and whether its version still fits. */
export type Checked = Static<typeof Checked>;

const Told = obj({ by: str(), reads: arr(Checked) });

const Found = obj({ path: str(), lines: arr(str()), more: bool() });

/** Lines of a repo's code that match a search. */
export type Found = Static<typeof Found>;

const ReadKey = obj({ by: RepoIdentity, repo: RepoIdentity });

export const Folder = str({ min: 1, max: 1000 });

/** The read-only repos of a place's repos. */
export const ReadsKind = reposPlugin.thing("reads", {
	version: 1,
	make: { atLeast: editor },
	state: { reads: Reads, notes: Notes },
	methods: {
		/** Gets `repo` at `version` onto this machine and adds it to what `by` reads, or replaces how `by` reads it. */
		add: method(
			obj({ by: RepoText, repo: RepoText, version: opt(Version), reason: Reason, package: opt(PackageName) }),
			obj({ read: Read, path: str() }),
		),
		remove: method(ReadKey, nul()),
		note: method(obj({ repo: RepoIdentity, by: opt(RepoIdentity), text: NoteText, replaces: opt(str()) }), nul()),
		forget: method(obj({ note: str() }), nul()),
		check: method(obj({}), arr(Checked)),
		/** The repo `folder` is a checkout of (`""` for none) and what it reads. */
		told: method(obj({ folder: Folder }), Told),
		search: method(obj({ repo: RepoIdentity, by: opt(RepoIdentity), text: str({ min: 1, max: 300 }) }), Found),
		/** Writes `repos.json` into `folder`; answers its path. */
		save: method(obj({ folder: Folder }), str()),
		/** Adds what the `repos.json` in `folder` holds. */
		load: method(obj({ folder: Folder }), nul()),
	},
	ticks: {
		read: { label: messages.message("tickRead"), gives: ["reads", "notes", "check"], atLeast: viewer },
		edit: {
			label: messages.message("tickEdit"),
			gives: ["read", "remove", "note", "forget", "told", "search"],
			atLeast: participant,
		},
		get: {
			label: messages.message("tickGet"),
			gives: ["edit", "add"],
			atLeast: { people: editor, agents: participant },
		},
		files: { label: messages.message("tickFiles"), for: "people", gives: ["get", "save", "load"], atLeast: editor },
	},
});

export type ReadsId = IdOf<typeof ReadsKind>;

export const ReadsView = reposPlugin.view("reads");
