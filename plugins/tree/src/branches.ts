// The branches of a session, live, from what its worker stores: read whole once, then moved on by each stored commit.
import type { Context } from "@earendil-works/pi-roam/v1";
import { type ConversationKey, conversationKey, inputAuthor, saidParts } from "@earendil-works/pi-roam/v1/harness";
import {
	type CommitPublication,
	type ConversationId,
	type ConversationRecord,
	defineDoc,
	type EntryRecord,
	type Harness,
	LiveDoc,
	type Observation,
	type Observer,
	type Tx,
} from "@earendil-works/pi-roam/v1/worker";
import { type Branch, SAID_MAX, type Turn } from "../contract.ts";
import { treePlugin } from "../plugin.ts";
import { entriesFrom, isMessage } from "./entries.ts";

const PAGE = 200;

export const NamesDoc = defineDoc<{ names: Record<ConversationKey, string> }>({
	kind: treePlugin.id("names"),
	version: 1,
	scope: "session",
	initial: () => ({ names: {} }),
	checkpointWhen: () => true,
});

export const HiddenDoc = defineDoc<{ hidden: Record<ConversationKey, number> }>({
	kind: treePlugin.id("hidden"),
	version: 1,
	scope: "session",
	initial: () => ({ hidden: {} }),
	checkpointWhen: () => true,
});

interface Seen {
	readonly record: ConversationRecord;
	readonly turns: Turn[];
	working: boolean | undefined;
}

/** Follows the branches of `durable`'s session with `observer`. */
export async function followBranches(
	durable: Harness,
	observer: Observer<Branch[]>,
	context: Context,
): Promise<Observation<Branch[]>> {
	const seen = new Map<ConversationId, Seen>();
	let names: Readonly<Record<ConversationKey, string>> | undefined;
	let hidden: Readonly<Record<ConversationKey, number>> | undefined;
	let attached = false;

	const now = (): Branch[] =>
		[...seen.values()].map(({ record: { id, parent }, turns, working = false }) => {
			const conversation = conversationKey(id);
			const name = names?.[conversation];
			const hiddenAt = hidden?.[conversation];

			return {
				conversation,
				...(parent === undefined
					? {}
					: { from: { conversation: conversationKey(parent.conversationId), at: parent.at } }),
				...(name === undefined ? {} : { name }),
				...(hiddenAt === undefined ? {} : { hiddenAt }),
				working,
				turns: [...turns],
			};
		});

	const observation = await durable.commit(async (tx) => {
		const observing = durable.observeCommits({
			advance: ({ changes }, at) => {
				const moved = changes
					.toSorted((a, b) => order(a) - order(b))
					.map((change) => {
						if (
							change.type === "document" &&
							change.kind === "change" &&
							change.record.kind === NamesDoc.definition.kind
						) {
							names = (change.value as { names: Record<ConversationKey, string> }).names;

							return true;
						}

						if (
							change.type === "document" &&
							change.kind === "change" &&
							change.record.kind === HiddenDoc.definition.kind
						) {
							hidden = (change.value as { hidden: Record<ConversationKey, number> }).hidden;

							return true;
						}

						return takes(seen, change);
					})
					.includes(true);

				if (moved && attached) {
					const value = now();
					observer.advance({ kind: "value", value, ops: [["r", value]], retired: false }, at);
				}
			},
			end: (end) => {
				observer.end(end);
			},
		});

		await readAll(tx, seen);

		return observing;
	}, context);

	names ??= (await durable.snapshot(NamesDoc, context))?.names;
	hidden ??= (await durable.snapshot(HiddenDoc, context))?.hidden;

	for (const [id, each] of seen) {
		each.working ??= (await durable.snapshot(LiveDoc, id, context))?.run !== undefined;
	}

	attached = true;

	return {
		value: now(),
		detach: () => {
			observation.detach();
		},
	};
}

type Change = CommitPublication["changes"][number];

/** Conversations come before their entries, and entries in the order they were made; a commit lists them in none. */
function order(change: Change): number {
	if (change.type === "conversation") {
		return -1;
	}

	return change.type === "entry" ? change.value.id : 0;
}

async function readAll(tx: Tx, seen: Map<ConversationId, Seen>): Promise<void> {
	let page = await tx.scanConversations({ order: "ascending" }, PAGE);

	for (;;) {
		for (const record of page.items) {
			takeConversation(seen, record);
		}

		if (page.next === undefined) {
			break;
		}

		page = await tx.scanConversations({ order: "ascending" }, PAGE, page.next);
	}

	for (const id of seen.keys()) {
		for await (const entry of entriesFrom(tx, id, seen.get(id)?.record.parent?.at)) {
			takeEntry(seen, entry, id);
		}
	}
}

/** Takes a stored change in; whether the branches are others now. */
function takes(seen: Map<ConversationId, Seen>, change: Change): boolean {
	switch (change.type) {
		case "conversation":
			return takeConversation(seen, change.value);
		case "entry":
			return takeEntry(seen, change.value, change.value.conversationId);
		case "document": {
			const each = change.conversationId === undefined ? undefined : seen.get(change.conversationId);

			if (each === undefined || change.kind !== "change" || change.record.kind !== LiveDoc.definition.kind) {
				return false;
			}

			const working = change.value["run"] !== undefined;
			const moved = each.working !== working;
			each.working = working;

			return moved;
		}

		case "document.copy":
		case "submission":
		case "task":
			return false;
	}
}

/** A conversation a task owns is a subagent's or another plugin's, no branch of the chat. */
function takeConversation(seen: Map<ConversationId, Seen>, record: ConversationRecord): boolean {
	if (record.owner !== undefined || seen.has(record.id)) {
		return false;
	}

	seen.set(record.id, { record, turns: [], working: undefined });

	return true;
}

function takeEntry(seen: Map<ConversationId, Seen>, entry: EntryRecord, id: ConversationId): boolean {
	const turns = entry.conversationId === id ? seen.get(id)?.turns : undefined;

	if (turns === undefined) {
		return false;
	}

	if (isMessage(entry)) {
		turns.push(turnOf(entry));

		return true;
	}

	const answered = answerTime(entry);
	const last = turns.at(-1);

	if (answered === undefined || last === undefined) {
		return false;
	}

	turns[turns.length - 1] = { ...last, answeredAt: answered };

	return true;
}

function turnOf(entry: EntryRecord): Turn {
	return {
		entry: entry.id,
		said: saidIn(entry).replace(/\s+/gu, " ").trim().slice(0, SAID_MAX),
		byPerson: inputAuthor(entry)?.kind === "person",
		at: entry.model?.[0]?.timestamp ?? 0,
	};
}

/** What the sender of `entry` wrote, without what Roam adds for the model. */
export function saidIn(entry: EntryRecord): string {
	const content = entry.model?.[0]?.content;

	if (content === undefined || typeof content === "string") {
		return content ?? "";
	}

	return saidParts<{ readonly type: string; readonly text?: string }>(content, entry)
		.flatMap(({ text }) => (text === undefined ? [] : [text]))
		.join("\n");
}

/** When `entry` ended its run's answer: an assistant's message that calls no tool. */
function answerTime(entry: EntryRecord): number | undefined {
	const message = entry.model?.[0];

	return message?.role === "assistant" && !message.content.some(({ type }) => type === "toolCall")
		? message.timestamp
		: undefined;
}
