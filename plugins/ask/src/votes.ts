// When a vote is over, and what came out of it.
import type { AskAnswer, AskInput, Settled } from "../contract.ts";
import { type Row, settledRows, wordsOf } from "./answers.ts";

type Questions = AskInput["questions"];

export interface Voter {
	readonly name: string;
	readonly answer: AskAnswer;
}

interface Tally {
	readonly addressees: readonly unknown[];
	readonly responses: readonly ({ kind: "answer"; answer: AskAnswer } | { kind: "decline" })[];
	readonly expired: boolean;
}

/** How the form is voted on; undefined when the first answer settles it. */
export function voteOf({ decide }: Pick<AskInput, "decide">): "majority" | "everyone" | undefined {
	return decide === "first" ? undefined : decide;
}

/** How many voted once the vote is over; undefined while it goes on. */
export function votesOf(
	questions: Questions,
	decide: "majority" | "everyone",
	{ addressees, responses, expired }: Tally,
): { votes: number } | undefined {
	const answers = responses.flatMap((each) => (each.kind === "answer" ? [each.answer] : []));
	const done = { votes: answers.length };

	if (expired) {
		return answers.length === 0 ? undefined : done;
	}

	if (responses.length >= addressees.length) {
		return done;
	}

	const agreed = questions.every((question, index) => {
		const [most] = picksOf(
			question,
			answers.map((answer) => ({ name: "", answer })),
			index,
		);

		return most !== undefined && most.by.length > addressees.length / 2;
	});

	return decide === "majority" && agreed ? done : undefined;
}

/** A row per question with who picked what, the most votes first; `answer` is what won, absent for a tie. */
export function votedRows(input: AskInput, voters: readonly Voter[]): Settled["rows"] {
	const rows = voters.map(({ name, answer }) => ({ name, rows: settledRows(input, answer) }));

	return input.questions.map((question, index): Row => {
		const picks = picksOf(question, voters, index);
		const [most, next] = picks;
		const won = most !== undefined && most.by.length > (next?.by.length ?? 0);

		return {
			label: question.label,
			...(won ? { answer: most.answer } : {}),
			picks,
			notes: rows.flatMap(({ name, rows: own }) => (own[index]?.notes ?? []).map((note) => ({ ...note, by: name }))),
		};
	});
}

function picksOf({ options = [] }: Questions[number], voters: readonly Voter[], index: number) {
	const picks = new Map<string, string[]>(options.map(({ label }) => [label, []]));

	for (const { name, answer } of voters) {
		for (const words of wordsOf(answer.answers[index])) {
			picks.set(words, [...(picks.get(words) ?? []), name]);
		}
	}

	return [...picks]
		.filter(([, by]) => by.length > 0)
		.map(([answer, by]) => ({ answer, by }))
		.sort((one, other) => other.by.length - one.by.length);
}
