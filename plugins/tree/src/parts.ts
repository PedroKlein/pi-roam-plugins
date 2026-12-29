// What one branch has beyond what it shares with the ones it is compared to.
import { type ConversationKey, conversationId } from "@earendil-works/pi-roam/v1/harness";
import type { EntryId, EntryRecord, Tx } from "@earendil-works/pi-roam/v1/worker";
import { entriesFrom, isMessage } from "./entries.ts";

const WRITES = new Set(["edit", "write"]);

/** The first entry of `conversation` that not all of `others` have; `undefined` when it adds no message to them. */
export async function partStart(
	tx: Tx,
	conversation: ConversationKey,
	others: readonly ConversationKey[],
): Promise<EntryId | undefined> {
	let shared: ReadonlySet<EntryId> | undefined;

	for (const other of others) {
		const ids = new Set<EntryId>();

		for await (const { id } of entriesFrom(tx, conversationId(other))) {
			if (shared?.has(id) !== false) {
				ids.add(id);
			}
		}

		shared = ids;
	}

	let start: EntryId | undefined;

	for await (const entry of entriesFrom(tx, conversationId(conversation))) {
		start ??= shared?.has(entry.id) === true ? undefined : entry.id;

		if (start !== undefined && isMessage(entry)) {
			return start;
		}
	}

	return undefined;
}

export async function measure(
	tx: Tx,
	conversation: ConversationKey,
	others: readonly ConversationKey[],
): Promise<{ readonly cost: number; readonly files: string[] }> {
	const start = await partStart(tx, conversation, others);
	const files = new Set<string>();
	let cost = 0;

	if (start !== undefined) {
		for await (const entry of entriesFrom(tx, conversationId(conversation), start)) {
			cost += costOf(entry);

			for (const file of writtenIn(entry)) {
				files.add(file);
			}
		}
	}

	return { cost, files: [...files] };
}

function costOf({ model = [] }: EntryRecord): number {
	return model.reduce((sum, message) => (message.role === "assistant" ? sum + message.usage.cost.total : sum), 0);
}

function writtenIn({ model = [] }: EntryRecord): readonly string[] {
	return model
		.flatMap((message) => (message.role === "assistant" ? message.content : []))
		.flatMap((part) => {
			const path = part.type === "toolCall" && WRITES.has(part.name) ? part.arguments["path"] : undefined;

			return typeof path === "string" ? [path] : [];
		});
}
