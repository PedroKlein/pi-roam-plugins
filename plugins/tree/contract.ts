// What the facets share: a session's branches, served by its worker, and the entry its notes are.
import {
	arr,
	bool,
	int,
	method,
	nul,
	obj,
	opt,
	Session,
	SessionId,
	type Static,
	str,
} from "@earendil-works/pi-roam/v1";
import { ConversationKey, Location } from "@earendil-works/pi-roam/v1/harness";
import type { EntryId } from "@earendil-works/pi-roam/v1/worker";
import { treePlugin } from "./plugin.ts";

export const SAID_MAX = 300;

const At = int<EntryId>({ min: 1 });

const Turn = obj({
	entry: At,
	said: str({ max: SAID_MAX }),
	byPerson: bool(),
	at: int(),
	answeredAt: opt(int()),
});

/** One message to the agent, by its entry: its first words, when it was sent and when its run's answer ended. */
export type Turn = Static<typeof Turn>;

const Branch = obj({
	conversation: ConversationKey,
	from: opt(obj({ conversation: ConversationKey, at: At })),
	name: opt(str()),
	working: bool(),
	turns: arr(Turn),
});

/** One of the session's conversations a person can talk in: where it left another, and the messages of its own. */
export type Branch = Static<typeof Branch>;

const Spot = { conversation: ConversationKey, turn: At };

export const BranchName = str({ max: 60 });

/** The branches of a session's chat. Its ticks are named like the session's own, so a person has the same here. */
export const Tree = treePlugin.remote("tree", {
	version: 2,
	params: { session: SessionId },
	hostAddress: ({ session }) => Session({ session }),
	admission: obj({}),
	state: { branches: arr(Branch) },
	methods: {
		/** A new branch without message `turn` and what follows; answers what the message said. */
		before: method(obj(Spot), obj({ conversation: ConversationKey, said: str() })),
		/** A new branch right after the answer to message `turn`. */
		after: method(obj(Spot), obj({ conversation: ConversationKey })),
		/** Names a branch; an empty name takes it away. */
		rename: method(obj({ conversation: ConversationKey, name: BranchName }), nul()),
		/** Writes what `left` holds beyond `to` into `to`, for its model to read. */
		summarize: method(obj({ left: ConversationKey, to: ConversationKey }), nul()),
		/**
		 * The entries up to the answer to message `turn` as text, a piece of it from `start` on, for `fill` in another
		 * session. In pieces because Roam closes the link of a page that sends more than 1 MiB at once.
		 */
		copy: method(obj({ ...Spot, start: int({ min: 0 }) }), obj({ text: str(), last: bool() })),
		/**
		 * Takes the next piece of another session's `copy`; the last one starts this session's chat with its entries,
		 * which now work in `worktree`. Refused once the chat holds a message.
		 */
		fill: method(obj({ start: int({ min: 0 }), text: str(), last: bool(), worktree: opt(str()) }), nul()),
		/** Whether the branch works in a git repository. */
		inRepository: method(obj({ conversation: ConversationKey }), bool()),
		/** Adds a worktree of the branch's repository at its last commit, on a new git branch called after `name`. */
		addWorktree: method(obj({ conversation: ConversationKey, name: str({ min: 1, max: 200 }) }), Location),
		/** Takes back what `addWorktree` made at `folder`, git branch included; refused by git once it holds changes. */
		removeWorktree: method(obj({ conversation: ConversationKey, folder: str() }), nul()),
	},
	ticks: {
		read: { gives: ["branches", "copy", "inRepository"] },
		configure: { gives: ["before", "after", "rename", "summarize", "fill", "addWorktree", "removeWorktree"] },
	},
});

/** What the plugin adds to a chat: the summary of a branch its person left, or the folder a copied chat works in. */
export type Note =
	| { readonly kind: "summary"; readonly text: string }
	| { readonly kind: "moved"; readonly folder: string };

export const NoteEntry = treePlugin.entry<Note>("note");
