// What the plugin itself tells a branch's model, drawn in the chat as a card.
import type { EntryDraft } from "@earendil-works/pi-roam/v1/worker";
import { type Note, NoteEntry } from "../contract.ts";

/** Carries `text`, the summary of a branch its person left, into the branch they went to. */
export function summaryEntry(text: string, at: number): EntryDraft {
	return noteEntry(
		{ kind: "summary", text },
		`Before this, the person tried another way from here and left it. What came of it:\n\n${text}`,
		at,
	);
}

/** Tells a chat copied into another session that its files are now in `folder`. */
export function movedEntry(folder: string, at: number): EntryDraft {
	return noteEntry(
		{ kind: "moved", folder },
		`This chat goes on in a session of its own, in the git worktree ${folder}, made from the last commit. Files named above by a full path are in the folder the chat was copied from, where another session may be working: use the same files under ${folder} instead.`,
		at,
	);
}

function noteEntry(data: Note, text: string, timestamp: number): EntryDraft {
	return { kind: NoteEntry.kind, model: [{ role: "user", content: [{ type: "text", text }], timestamp }], data };
}
