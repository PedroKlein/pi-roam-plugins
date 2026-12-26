// A session's tree on the page, and moving its chat from one branch to another.
import type { Context, SessionId } from "@earendil-works/pi-roam/v1";
import type { ConversationKey } from "@earendil-works/pi-roam/v1/harness";
import { type Held, useHeld } from "@earendil-works/pi-roam/v1/web";
import { useMainConversation, useSessionAgent } from "@earendil-works/pi-roam/v1/web/sessions";
import { useMemo } from "react";
import { type Branch, Tree as TreeContract } from "../contract.ts";
import { type Node, type Tree, treeOf } from "./tree.ts";

const READ = ["branches"] as const;

type HeldTree = Held<typeof TreeContract, typeof READ>;

export interface ChatTree {
	readonly session: SessionId;
	readonly main: ConversationKey;
	readonly branches: readonly Branch[];
	readonly tree: Tree;
	readonly held: HeldTree;
	/** Moves the chat, for everyone in the session; `undefined` for who may only read it. */
	readonly move: Move | undefined;
}

export interface Move {
	/** Goes to the branch `conversation`. */
	readonly to: (conversation: ConversationKey, context: Context) => Promise<void>;
	/** Starts a branch in place of message `node`, its words in the message box, and goes there. */
	readonly before: (node: SentNode, context: Context) => Promise<void>;
	/** Starts a branch after the answer to message `node` and goes there. */
	readonly after: (node: SentNode, context: Context) => Promise<void>;
}

/** A message, not the start of an empty branch. */
export type SentNode = Node & { readonly turn: NonNullable<Node["turn"]> };

export const isSent = (node: Node): node is SentNode => node.turn !== undefined;

/** Session `session`'s tree; `undefined` while it loads or where the reader has none. */
export function useChatTree(session: SessionId): ChatTree | undefined {
	const hold = useHeld(TreeContract, { session }, READ);
	const agent = useSessionAgent(session, []);
	const stands = useMainConversation(session);
	const held = hold.kind === "ready" ? hold.held : undefined;
	const setMain = agent.kind === "ready" ? agent.held.can.configure?.setMain : undefined;
	const main = stands.kind === "ready" ? stands.main : undefined;
	const branches = held?.data.branches;

	const tree = useMemo(
		() => (branches === undefined || main === undefined ? undefined : treeOf(branches, main)),
		[branches, main],
	);

	return useMemo(() => {
		if (held === undefined || branches === undefined || main === undefined || tree === undefined) {
			return undefined;
		}

		const may = held.can.configure;

		if (may === undefined || setMain === undefined) {
			return { session, main, branches, tree, held, move: undefined };
		}

		const to = async (conversation: ConversationKey, context: Context) => {
			await setMain({ conversation }, context);
		};

		// The branch a person leaves an empty one from is still the one they came from.
		const left = tree.isNew ? (leftFor(session, main)?.left ?? main) : main;

		const goNew = async (made: { conversation: ConversationKey; said?: string }, context: Context) => {
			kept.set(keyOf(session, made.conversation), { left, said: made.said });
			await to(made.conversation, context);
		};

		const spot = ({ branch: { conversation }, turn: { entry: turn } }: SentNode) => ({ conversation, turn });

		return {
			session,
			main,
			branches,
			tree,
			held,
			move: {
				to,
				before: async (node, context) => goNew(await may.before(spot(node), context), context),
				after: async (node, context) => goNew(await may.after(spot(node), context), context),
			},
		};
	}, [session, held, branches, main, tree, setMain]);
}

interface Left {
	readonly left: ConversationKey;
	readonly said: string | undefined;
}

/** Where this page's person came from when they started a branch, and the words it starts with. */
const kept = new Map<string, Left>();

const keyOf = (session: SessionId, conversation: ConversationKey): string => `${session} ${conversation}`;

export function leftFor(session: SessionId, conversation: ConversationKey): Left | undefined {
	return kept.get(keyOf(session, conversation));
}

/** The words branch `conversation` starts with, given once. */
export function takeWords(session: SessionId, conversation: ConversationKey): string | undefined {
	const found = leftFor(session, conversation);

	if (found?.said !== undefined) {
		kept.set(keyOf(session, conversation), { ...found, said: undefined });
	}

	return found?.said;
}
