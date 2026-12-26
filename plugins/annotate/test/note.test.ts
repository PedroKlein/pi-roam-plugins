import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
	Composer,
	type ComposerActions,
	type ComposerChip,
	type ComposerInsertOptions,
	type ComposerValue,
} from "@earendil-works/elanor-react";
import { dropNote, type Note, notesIn, saveNote } from "../src/note.ts";

type Segment = string | ComposerChip;

/** The composer as the notes see it: a value, `getValue` and `insert` at the end or over a chip's range. */
function composer(initial: readonly Segment[] = []) {
	let value: Segment[] = [...initial];
	const length = (segment: Segment) => (typeof segment === "string" ? segment.length : 1);

	const insert = (content: Segment | readonly Segment[], options?: ComposerInsertOptions) => {
		const parts: readonly Segment[] = isSegments(content) ? content : [content];
		const at = options?.at;

		if (at === undefined || typeof at === "string") {
			value = [...value, ...parts];

			return true;
		}

		const next: Segment[] = [];
		let offset = 0;
		for (const segment of value) {
			const end = offset + length(segment);
			if (typeof segment !== "string" && offset === at.start && end === at.end) {
				next.push(...parts);
			} else {
				next.push(segment);
			}

			offset = end;
		}

		value = next;

		return true;
	};

	const actions = { getValue: () => value, insert } as unknown as ComposerActions;

	return { actions, value: (): ComposerValue => value, sent: () => Composer.valueToText(value, chipText) };
}

function isSegments(content: Segment | readonly Segment[]): content is readonly Segment[] {
	return Array.isArray(content);
}

function chipText(chip: ComposerChip): string {
	return (chip as ComposerChip & { text: string }).text;
}

const passage = { row: "r1", start: 4, end: 12, quote: "50 teams" } as const;

function note(over: Partial<Note> = {}): Note {
	return { id: "n1", ...passage, author: { kind: "agent" }, kind: "comment", text: "Start smaller.", ...over };
}

describe("notes in the composer", () => {
	it("sends each kind as a quote of the passage and a labelled line", () => {
		const cases: readonly [Partial<Note>, string][] = [
			[{ kind: "comment", text: "Start smaller." }, "> 50 teams\n\nComment: Start smaller."],
			[{ kind: "replace", text: "10 teams" }, "> 50 teams\n\nReplace with: 10 teams"],
			[{ kind: "remove", text: "" }, "> 50 teams\n\nRemove this."],
			[{ kind: "remove", text: "Out of scope." }, "> 50 teams\n\nRemove this: Out of scope."],
			[{ kind: "question", text: "Why 50?" }, "> 50 teams\n\nQuestion: Why 50?"],
		];

		for (const [over, expected] of cases) {
			const box = composer();
			saveNote(box.actions, note(over), "label");
			assert.equal(box.sent().trim(), expected);
		}
	});

	it("names the author of a passage that isn't the agent's", () => {
		const mine = composer();
		saveNote(mine.actions, note({ author: { kind: "me" } }), "label");
		assert.equal(mine.sent().trim(), "> 50 teams\n> — me\n\nComment: Start smaller.");

		const anna = composer();
		saveNote(anna.actions, note({ author: { kind: "other", name: "Anna" } }), "label");
		assert.equal(anna.sent().trim(), "> 50 teams\n> — Anna\n\nComment: Start smaller.");
	});

	it("quotes every line of a passage over several lines", () => {
		const box = composer();
		saveNote(box.actions, note({ quote: "first\nsecond" }), "label");
		assert.equal(box.sent().trim(), "> first\n> second\n\nComment: Start smaller.");
	});

	it("marks which of the repeated words a note is on, in the quote and in what it asks", () => {
		const around = { before: "Week two: everyone else, in batches of ", after: "." };
		const quote = "> Week two: everyone else, in batches of [50 teams].";

		const cases: readonly [Partial<Note>, string][] = [
			[{ kind: "comment", text: "Smaller." }, "Comment on [50 teams]: Smaller."],
			[{ kind: "replace", text: "10 teams" }, "Replace [50 teams] with: 10 teams"],
			[{ kind: "remove", text: "" }, "Remove [50 teams]."],
			[{ kind: "question", text: "Why 50?" }, "Question about [50 teams]: Why 50?"],
		];

		for (const [over, asks] of cases) {
			const box = composer();
			saveNote(box.actions, note({ ...over, around }), "label");
			assert.equal(box.sent().trim(), `${quote}\n\n${asks}`);
		}
	});

	it("quotes the words with the line breaks a person sees, where the page's text runs them together", () => {
		const box = composer();
		saveNote(box.actions, note({ quote: "pilot listWeek two", words: "pilot list\nWeek two" }), "label");
		assert.equal(box.sent().trim(), "> pilot list\n> Week two\n\nComment: Start smaller.");
	});

	it("quotes a code block as code", () => {
		const box = composer();
		saveNote(box.actions, note({ quote: "const a = 1;\nconst b = 2;", code: true }), "label");
		assert.equal(box.sent().trim(), "> ```\n> const a = 1;\n> const b = 2;\n> ```\n\nComment: Start smaller.");
	});

	it("reads back the notes it saved, and only those", () => {
		const box = composer([
			"Look at these: ",
			{ kind: "paste", id: "other", label: "3 lines", text: "a\nb\nc" } as ComposerChip,
		]);

		const saved = note({ author: { kind: "other", name: "Anna" }, kind: "replace", text: "10 teams" });
		saveNote(box.actions, saved, "Replace: 10 teams");
		assert.deepEqual(notesIn(box.value()), [saved]);
	});

	it("replaces a saved note in place and drops it", () => {
		const box = composer(["before "]);
		saveNote(box.actions, note(), "label");
		box.actions.insert(" after");
		saveNote(box.actions, note({ kind: "question", text: "Why?" }), "label");
		assert.equal(notesIn(box.value()).length, 1);
		assert.equal(notesIn(box.value())[0]?.kind, "question");
		assert.equal(box.value()[0], "before ");
		assert.equal(box.value().at(-1), " after");

		dropNote(box.actions, "n1");
		assert.deepEqual(notesIn(box.value()), []);
		assert.deepEqual(box.value(), ["before ", " after"]);
	});

	it("ignores a chip whose stored note is damaged", () => {
		const damaged = { kind: "paste", id: 'pedroklein.annotate:{"id":1}', label: "x", text: "x" } as ComposerChip;
		assert.deepEqual(notesIn([damaged]), []);
	});
});
