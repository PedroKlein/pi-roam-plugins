// The rules of questions and answers, and the words the agent gets them in.
import type { AskAnswer, AskInput, Settled } from "../contract.ts";
import { pictureProblem } from "./pictures.ts";

type Questions = AskInput["questions"];

export type Row = Settled["rows"][number];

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

		for (const option of options) {
			const problem = option.picture === undefined ? undefined : pictureProblem(option.picture);

			if (problem !== undefined) {
				return `The picture of "${option.label}": ${problem}`;
			}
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

export function emptyAnswer({ questions }: Pick<AskInput, "questions">): AskAnswer {
	return { answers: questions.map(() => ({ picked: [] })) };
}

/** `answer` with the options `labels` picked, in the question's order; a note goes with its option. */
export function withPicked(
	{ type, options = [] }: Questions[number],
	{ custom, notes = {} }: AskAnswer["answers"][number],
	labels: readonly string[],
): AskAnswer["answers"][number] {
	return type === "single"
		? { picked: labels.slice(0, 1) }
		: {
				...(custom === undefined ? {} : { custom }),
				picked: options.map(({ label }) => label).filter((label) => labels.includes(label)),
				notes: Object.fromEntries(Object.entries(notes).filter(([label]) => labels.includes(label))),
			};
}

/** What `answer` says, option by option. */
export function wordsOf(answer: AskAnswer["answers"][number] | undefined): string[] {
	const { picked, custom } = answer ?? { picked: [] };

	return [...picked, ...(isBlank(custom) ? [] : [custom.trim()])];
}

export function settledRows({ questions }: AskInput, { answers }: AskAnswer): Row[] {
	return questions.map(({ label, options = [] }, index) => {
		const { notes = {} } = answers[index] ?? {};
		const parts = wordsOf(answers[index]);

		return {
			label,
			...(parts.length === 0 ? {} : { answer: parts.join(", ") }),
			notes: options.flatMap((option) => {
				const words = notes[option.label];

				return isBlank(words) ? [] : [{ option: option.label, note: words.trim() }];
			}),
		};
	});
}

/** What the agent reads once the form with `title` ended. */
export function settledText({ status, rows, by }: Settled, title: string): string {
	if (status !== "resolved") {
		const how =
			status === "declined" ? `${by?.name ?? "The people asked"} left this to you` : "Nobody answered in time";

		return `${how}: ${title}\nGo on with your best judgment: take the options you recommended, and say what you chose.`;
	}

	return [
		isVote(rows)
			? "The vote on your questions:"
			: `Answers to your questions${by === undefined ? "" : ` from ${by.name}`}:`,
		...rows.flatMap((row) => [
			`- ${row.label}: ${outcomeOf(row)}`,
			...row.notes.map(
				(each) => `    → ${each.by === undefined ? "" : `${each.by} `}on "${each.option}": "${each.note}"`,
			),
		]),
	].join("\n");
}

export const isVote = (rows: Settled["rows"]): boolean => rows.some(({ picks }) => picks !== undefined);

function outcomeOf({ answer, picks = [] }: Row): string {
	if (picks.length === 0) {
		return answer ?? "(skipped: use your best judgment)";
	}

	const votes = picks.map((pick) => `${pick.answer} (${pick.by.join(", ")})`).join("; ");

	return `${answer === undefined ? "a tie, so weigh the votes yourself" : `${answer} won`}. Votes: ${votes}`;
}

function isBlank(text: string | undefined): text is undefined {
	return text === undefined || text.trim() === "";
}
