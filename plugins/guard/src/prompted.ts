// Whose message a conversation is working on.
import type { Context } from "@earendil-works/pi-roam/v1";
import { inputAuthor, saidParts } from "@earendil-works/pi-roam/v1/harness";
import type { EntryRecord } from "@earendil-works/pi-roam/v1/web";
import type { GuardInput } from "../contract.ts";

/** A conversation's entries, newest first, as a tool's hook reads them. */
interface Entries<Cursor> {
	entries(
		query: object,
		limit: number,
		cursor: Cursor | undefined,
		context: Context,
	): Promise<{ readonly items: readonly EntryRecord[]; readonly next?: Cursor | undefined }>;
}

const PAGE = 50;

const SHOWN = 80;

/** The newest message the conversation got, when a person sent it. */
export async function promptedBy<Cursor>(api: Entries<Cursor>, context: Context): Promise<GuardInput["prompted"]> {
	let cursor: Cursor | undefined;

	do {
		const page = await api.entries({}, PAGE, cursor, context);

		for (const entry of page.items) {
			const author = inputAuthor(entry);

			if (author !== undefined) {
				return author.kind === "person"
					? { person: author.person, name: author.name, text: startOf(entry) }
					: undefined;
			}
		}

		cursor = page.next;
	} while (cursor !== undefined);

	return undefined;
}

function startOf(entry: EntryRecord): string {
	const content = entry.model?.[0]?.content;
	const parts = typeof content === "object" ? saidParts<{ type: string; text?: string }>(content, entry) : [];
	const text = (parts[0]?.text ?? "").replace(/\s+/g, " ").trim();

	return text.length > SHOWN ? `${text.slice(0, SHOWN).trimEnd()}…` : text;
}
