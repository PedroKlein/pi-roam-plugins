// The rules of questions and answers, and the words the agent gets them in.
import type { AskAnswer, AskInput, Settled } from "../contract.ts";

type Questions = AskInput["questions"];

export function questionsTitle(questions: Questions): string {
	const [first] = questions;

	return questions.length === 1 && first !== undefined
		? first.prompt
		: questions.map(({ label }) => label).join(" · ");
}

/** What is wrong with `questions`, in words for the agent. */
export function questionsProblem(questions: Questions): string | undefined {
	for (const { label, type, options = [] } of questions) {
		if (type === "text" ? options.length > 0 : options.length === 0) {
			return type === "text" ? `"${label}" is a text question: it takes no options` : `"${label}" needs options`;
		}

		if (new Set(options.map((option) => option.label)).size < options.length) {
			return `"${label}" has two options with the same label`;
		}
	}

	return undefined;
}

export function answerProblem(questions: Questions, { answers, note }: AskAnswer): string | undefined {
	if (answers.length !== questions.length) {
		return "one answer per question is needed";
	}

	for (const [index, question] of questions.entries()) {
		const { picked, custom, notes = {} } = answers[index] ?? { picked: [] };
		const labels = question.options?.map(({ label }) => label) ?? [];

		if (picked.some((label) => !labels.includes(label)) || new Set(picked).size < picked.length) {
			return `"${question.label}" has no such option`;
		}

		if (question.type === "single" && picked.length + (isBlank(custom) ? 0 : 1) > 1) {
			return `"${question.label}" takes one answer`;
		}

		if (Object.keys(notes).some((label) => !labels.includes(label))) {
			return `"${question.label}" has a note on no option of its own`;
		}
	}

	return isBlank(note) && answers.every((answer) => !isAnswered(answer)) ? "nothing is answered" : undefined;
}

export function isAnswered({ picked, custom, notes = {} }: AskAnswer["answers"][number]): boolean {
	return picked.length > 0 || !isBlank(custom) || Object.values(notes).some((note) => !isBlank(note));
}

export function settledRows({ questions }: AskInput, { answers, note }: AskAnswer): Omit<Settled, "status"> {
	return {
		rows: questions.map(({ label, options = [] }, index) => {
			const { picked, custom, notes = {} } = answers[index] ?? { picked: [] };
			const parts = [...picked, ...(isBlank(custom) ? [] : [custom.trim()])];

			return {
				label,
				...(parts.length === 0 ? {} : { answer: parts.join(", ") }),
				notes: options.flatMap((option) => {
					const words = notes[option.label];

					return isBlank(words) ? [] : [{ option: option.label, note: words.trim() }];
				}),
			};
		}),
		...(isBlank(note) ? {} : { note: note.trim() }),
	};
}

/** What the agent reads once the form with `title` ended. */
export function settledText({ status, rows, note }: Settled, title: string): string {
	if (status !== "resolved") {
		const how = status === "declined" ? "The person left this to you" : "Nobody answered in time";

		return `${how}: ${title}\nGo on with your best judgment: take the options you recommended, and say what you chose.`;
	}

	return [
		"Answers to your questions:",
		...rows.flatMap(({ label, answer, notes }) => [
			`- ${label}: ${answer ?? (notes.length > 0 ? "(nothing picked, see the notes)" : "(skipped: use your best judgment)")}`,
			...notes.map((each) => `    → on "${each.option}": "${each.note}"`),
		]),
		...(note === undefined ? [] : [`- Note on all of it: ${note}`]),
	].join("\n");
}

function isBlank(text: string | undefined): text is undefined {
	return text === undefined || text.trim() === "";
}
