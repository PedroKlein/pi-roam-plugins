// Reading a session's branches, and the entries of one, those of the branches it came from included.
import { inputAuthor } from "@earendil-works/pi-roam/v1/harness";
import type { ConversationId, ConversationRecord, EntryId, EntryRecord, Tx } from "@earendil-works/pi-roam/v1/worker";

const PAGE = 200;

/** The conversations a person can talk in, oldest first: one that a task owns is a subagent's or another plugin's. */
export async function* branchesIn(tx: Tx): AsyncGenerator<ConversationRecord> {
	let page = await tx.scanConversations({ order: "ascending" }, PAGE);

	for (;;) {
		yield* page.items.filter(({ owner }) => owner === undefined);

		if (page.next === undefined) {
			return;
		}

		page = await tx.scanConversations({ order: "ascending" }, PAGE, page.next);
	}
}

/** The entries visible in conversation `id` from entry `from` on, oldest first. */
export async function* entriesFrom(tx: Tx, id: ConversationId, from?: EntryId): AsyncGenerator<EntryRecord> {
	const query = {
		conversationId: id,
		order: "ascending",
		...(from === undefined ? {} : { minEntryId: from }),
	} as const;

	let page = await tx.scanEntries(query, PAGE);

	while (page.items.length > 0) {
		yield* page.items;

		if (page.next === undefined) {
			return;
		}

		page = await tx.scanEntries(query, PAGE, page.next);
	}
}

/** Whether `entry` is a message someone sent the agent, not a subagent's report back to it. */
export function isMessage(entry: EntryRecord): boolean {
	const author = inputAuthor(entry);

	return author !== undefined && author.kind !== "subagent" && author.kind !== "conversation";
}

/** The last entry before message `turn` in conversation `id`; `undefined` when it opens the chat. */
export async function entryBefore(tx: Tx, id: ConversationId, turn: EntryId): Promise<EntryId | undefined> {
	const { items } = await tx.scanEntries({ conversationId: id, maxEntryId: turn }, 2);

	return items.find((entry) => entry.id < turn)?.id;
}

/** The last entry of what message `turn` led to in conversation `id`, before the next message. */
export async function entryAfter(tx: Tx, id: ConversationId, turn: EntryId): Promise<EntryId> {
	let last = turn;

	for await (const entry of entriesFrom(tx, id, turn)) {
		if (entry.id !== turn && isMessage(entry)) {
			break;
		}

		last = entry.id;
	}

	return last;
}
