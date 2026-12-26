// Every text a person reads.
import { annotatePlugin } from "./plugin.ts";

export const messages = annotatePlugin.messages({
	en: {
		comment: "Comment",
		replace: "Replace",
		remove: "Remove",
		question: "Question",
		commentHint: "What about it?",
		replaceHint: "Replace with…",
		removeHint: "Why remove it? (optional)",
		questionHint: "What do you want to know?",
		kind: "What the note asks for",
		pinpoint: "Pinpoint",
		pinpointHint:
			"Pinpoint: click a block to note it; j/k move, Enter notes, Esc ends. Hold ⌘⇧ for Pinpoint while held.",
		note: "Note",
		keeps: "Click away to keep it",
		save: "Save",
		cancel: "Cancel",
		delete: "Delete note",
		notes: (count: number) => (count === 0 ? "Notes" : `Notes (${String(count)})`),
		notesTitle: "Notes on this conversation",
		noNotes: "Select text in any message to add a note. Notes go with your next message.",
		edit: (quote: string) => `Edit the note on “${quote}”`,
		drop: (quote: string) => `Delete the note on “${quote}”`,
		label: (kind: string, words: string) => `${kind}: ${words}`,
	},
});
