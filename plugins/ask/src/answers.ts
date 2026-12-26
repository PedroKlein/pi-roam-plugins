// The rules of questions and answers, and the words the agent gets them in.
import type { AskAnswer, AskInput, Settled } from "../contract.ts";

type Questions = AskInput["questions"];

export function questionsTitle(questions: Questions): string {
	const [first] = questions;

	return questions.length === 1 && first !== undefined
		? first.prompt
		: `${String(questions.length)} questions: ${questions.map(({ label }) => label).join(", ")}`;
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

export function answerProblem(questions: Questions, { answers }: AskAnswer): string | undefined {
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

		if (Object.keys(notes).some((label) => !picked.includes(label))) {
			return `"${question.label}" has a note on an option that isn't picked`;
		}
	}

	return answers.every(({ picked, custom }) => picked.length === 0 && isBlank(custom))
		? "nothing is answered"
		: undefined;
}

export function settledRows({ questions }: AskInput, { answers }: AskAnswer): Omit<Settled, "status"> {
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
	};
}

/** What the agent reads once the form with `title` ended. */
export function settledText({ status, rows }: Settled, title: string): string {
	if (status !== "resolved") {
		const how = status === "declined" ? "The person left this to you" : "Nobody answered in time";

		return `${how}: ${title}\nGo on with your best judgment: take the options you recommended, and say what you chose.`;
	}

	return [
		"Answers to your questions:",
		...rows.flatMap(({ label, answer, notes }) => [
			`- ${label}: ${answer ?? "(skipped: use your best judgment)"}`,
			...notes.map((each) => `    → on "${each.option}": "${each.note}"`),
		]),
	].join("\n");
}

function isBlank(text: string | undefined): text is undefined {
	return text === undefined || text.trim() === "";
}
