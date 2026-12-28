// A note on a passage of the transcript, kept as a paste chip in the composer: the chip's text is what the agent gets,
// its id carries the note itself, so the draft keeps notes across reloads and sends them with the message.
import { Composer, type ComposerActions, type ComposerChip, type ComposerValue } from "@earendil-works/elanor-react";
import { bool, checkValue, int, lit, obj, opt, type Static, str, union } from "@earendil-works/pi-roam/v1";

/** What a note asks for. */
export const NOTE_KINDS = ["comment", "replace", "remove", "question"] as const;

/** What a note asks for: a comment, a replacement, a removal or a question. */
export type NoteKind = (typeof NOTE_KINDS)[number];

const AuthorSchema = union([
	obj({ kind: lit("agent") }),
	obj({ kind: lit("me") }),
	obj({ kind: lit("other"), name: str() }),
]);

const NoteSchema = obj({
	id: str(),
	row: str(),
	start: int({ min: 0 }),
	end: int({ min: 0 }),
	quote: str(),
	words: opt(str()),
	around: opt(obj({ before: str(), after: str() })),
	code: opt(bool()),
	author: AuthorSchema,
	kind: union(NOTE_KINDS.map((kind) => lit(kind))),
	text: str(),
});

/** Who wrote a passage: the agent, the reader, or someone else by name. */
export type Author = Static<typeof AuthorSchema>;

/**
 * A passage of the transcript: its row, its place in the row's text, its text there (`quote`), its words as a person
 * reads them where that differs (`words`, line breaks between blocks), the rest of its sentence where the message says
 * the same words more than once (`around`), whether it is code, and who wrote it.
 */
export type Passage = Pick<Note, "row" | "start" | "end" | "quote" | "words" | "around" | "code" | "author">;

/** A note on a passage. */
export type Note = Static<typeof NoteSchema>;

type NoteChip = ComposerChip & { readonly kind: "paste"; readonly label: string; readonly text: string };

const PREFIX = "pedroklein.annotate:";

/** The notes in the composer's value, in order. */
export function notesIn(value: ComposerValue): Note[] {
	const notes: Note[] = [];
	for (const segment of value) {
		const note = Composer.isChip(segment) ? noteInChip(segment.id) : undefined;
		if (note !== undefined) {
			notes.push(note);
		}
	}

	return notes;
}

/** Adds `note` at the end of the message, or replaces the saved note with its id where it is. */
export function saveNote(actions: ComposerActions, note: Note, label: string): void {
	const chip: NoteChip = {
		kind: "paste",
		id: `${PREFIX}${JSON.stringify(note)}`,
		label,
		text: `\n\n${noteText(note)}\n\n`,
	};

	actions.insert(chip, { at: placeOf(actions.getValue(), note.id) ?? "end" });
}

/** Removes the note with `id` from the message. */
export function dropNote(actions: ComposerActions, id: string): void {
	const at = placeOf(actions.getValue(), id);
	if (at !== undefined) {
		actions.insert([], { at });
	}
}

/** The note a chip with id `id` holds, if it holds one. */
export function noteInChip(id: string): Note | undefined {
	if (!id.startsWith(PREFIX)) {
		return undefined;
	}

	try {
		const value: unknown = JSON.parse(id.slice(PREFIX.length));

		return checkValue(NoteSchema, value) === undefined ? (value as Note) : undefined;
	} catch {
		return undefined;
	}
}

/** A passage's words as a person reads them. */
export function wordsOf(passage: Passage): string {
	return passage.words ?? passage.quote;
}

function placeOf(value: ComposerValue, id: string): { start: number; end: number } | undefined {
	let offset = 0;
	for (const segment of value) {
		if (!Composer.isChip(segment)) {
			offset += segment.length;
			continue;
		}

		if (noteInChip(segment.id)?.id === id) {
			return { start: offset, end: offset + 1 };
		}

		offset += 1;
	}

	return undefined;
}

function noteText(note: Note): string {
	const { around } = note;
	const words = wordsOf(note);
	const passage = around === undefined ? words : `${around.before}[${words}]${around.after}`;
	const quote = (note.code === true ? `\`\`\`\n${passage}\n\`\`\`` : passage).replace(/^/gm, "> ");
	const by = byline(note.author);

	return `${quote}${by === undefined ? "" : `\n> — ${by}`}\n\n${ask(note)}`;
}

function byline(author: Author): string | undefined {
	switch (author.kind) {
		case "agent":
			return undefined;
		case "me":
			return "me";
		case "other":
			return author.name;
	}
}

function ask(note: Note): string {
	const text = note.text.trim();
	const marked = note.around === undefined ? undefined : `[${wordsOf(note)}]`;
	switch (note.kind) {
		case "comment":
			return `Comment${marked === undefined ? "" : ` on ${marked}`}: ${text}`;
		case "replace":
			return `Replace${marked === undefined ? "" : ` ${marked}`} with: ${text}`;
		case "remove":
			return `Remove ${marked ?? "this"}${text === "" ? "." : `: ${text}`}`;
		case "question":
			return `Question${marked === undefined ? "" : ` about ${marked}`}: ${text}`;
	}
}
