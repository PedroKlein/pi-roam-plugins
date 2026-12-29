// A chat's entries carried into another session, where every entry gets a new id.
import type { ConversationId, EntryDraft, EntryId, EntryRecord, Tx } from "@earendil-works/pi-roam/v1/worker";

const PIECE = 256 * 1024;

/** Entries as JSON in ASCII, so that a piece is as many bytes as characters and none cuts a character in two. */
export function pieceOf(entries: readonly EntryRecord[], start: number): { text: string; last: boolean } {
	const all = JSON.stringify(entries).replace(
		/[^\x20-\x7e]/g,
		(unit) => `\\u${unit.charCodeAt(0).toString(16).padStart(4, "0")}`,
	);

	return { text: all.slice(start, start + PIECE), last: start + PIECE >= all.length };
}

/** Appends `entries` of another session to conversation `to`, oldest first, what they say of each other kept. */
export async function appendCopies(tx: Tx, to: ConversationId, entries: readonly EntryRecord[]): Promise<void> {
	const ids = new Map<EntryId, EntryId>();

	for (const { id, kind, model, data, head, edits } of entries) {
		const from = head === id ? "self" : ids.get(head ?? id);

		const kept = edits?.flatMap((edit) => {
			const target = ids.get(edit.target);

			return target === undefined ? [] : [{ ...edit, target }];
		});

		const draft: EntryDraft = {
			kind,
			...(model === undefined ? {} : { model }),
			...(data === undefined ? {} : { data }),
			...(from === undefined ? {} : { head: from }),
			...(kept === undefined ? {} : { edits: kept }),
		};

		ids.set(id, (await tx.appendEntry(to, draft)).id);
	}
}
