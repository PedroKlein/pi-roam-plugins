// The messages, and the answers to them, that say what a person searches for.
import type { ConversationId, EntryRecord, Tx } from "@earendil-works/pi-roam/v1/worker";
import type { Excerpt, Found } from "../contract.ts";
import { saidIn } from "./branches.ts";
import { entriesFrom, isMessage } from "./entries.ts";

const PAGE = 200;
const BEFORE = 40;
const AFTER = 120;

export async function find(tx: Tx, words: string): Promise<Found[]> {
	const found: Found[] = [];

	const wanted = new RegExp(
		words.replace(/[\\^$.*+?()[\]{}|/-]/g, String.raw`\$&`).replace(/\s+/g, String.raw`\s+`),
		"iu",
	);

	let page = await tx.scanConversations({ order: "ascending" }, PAGE);

	for (;;) {
		for (const { id, owner, parent } of page.items) {
			if (owner === undefined) {
				found.push(...(await findIn(tx, id, parent?.at, wanted)));
			}
		}

		if (page.next === undefined) {
			return found;
		}

		page = await tx.scanConversations({ order: "ascending" }, PAGE, page.next);
	}
}

async function findIn(
	tx: Tx,
	id: ConversationId,
	from: EntryRecord["id"] | undefined,
	wanted: RegExp,
): Promise<readonly Found[]> {
	const found: Found[] = [];
	let at: Found | undefined;

	const close = () => {
		if (at?.message !== undefined || at?.answer !== undefined) {
			found.push(at);
		}
	};

	for await (const entry of entriesFrom(tx, id, from)) {
		if (entry.conversationId !== id) {
			continue;
		}

		if (isMessage(entry)) {
			close();
			const message = excerptOf(saidIn(entry), wanted);
			at = { turn: entry.id, ...(message === undefined ? {} : { message }) };
		} else if (at !== undefined && at.answer === undefined) {
			const answer = excerptOf(answeredIn(entry), wanted);
			at = answer === undefined ? at : { ...at, answer };
		}
	}

	close();

	return found;
}

function answeredIn({ model = [] }: EntryRecord): string {
	return model
		.flatMap((message) => (message.role === "assistant" ? message.content : []))
		.flatMap((part) => (part.type === "text" ? [part.text] : []))
		.join("\n");
}

function excerptOf(text: string, wanted: RegExp): Excerpt | undefined {
	const plain = text.replace(/\s+/gu, " ").trim();
	const hit = wanted.exec(plain);

	if (hit === null) {
		return undefined;
	}

	const [match] = hit;
	const start = hit.index <= BEFORE ? 0 : plain.indexOf(" ", hit.index - BEFORE) + 1;
	const from = start === 0 || start > hit.index ? Math.min(start, hit.index) : start;
	const end = hit.index + match.length;

	return {
		before: `${from === 0 ? "" : "…"}${plain.slice(from, hit.index)}`,
		match,
		after: `${plain.slice(end, end + AFTER)}${plain.length > end + AFTER ? "…" : ""}`,
	};
}
