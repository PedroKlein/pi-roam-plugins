// The answers short enough for an alert's buttons, by the request's type and input.
import { type JsonValue, Question } from "@earendil-works/pi-roam/v1";

/** macOS shows more than a few buttons badly, and cuts long ones. */
const MOST = 3;
const LONGEST = 24;

export interface QuickAnswer {
	readonly label: string;
	readonly answer: JsonValue;
}

/** What this reads of a `pedroklein.ask.questions`: Ask's own contract isn't there without its plugin. */
interface AskForm {
	readonly questions?: readonly {
		readonly type?: string;
		readonly options?: readonly { readonly label: string }[];
	}[];
}

/** The buttons for a request, none when it needs its form. `input` is as its type's own schema took it. */
export function quickAnswers(type: string, input: unknown): readonly QuickAnswer[] {
	if (type === Question.name) {
		const { choices } = input as { readonly choices: readonly string[] };

		return short(choices.map((text) => ({ label: text, answer: { text } })));
	}

	if (type === "pedroklein.ask.questions") {
		const { questions = [] } = input as AskForm;
		const [only, more] = questions;

		return only?.type === "single" && more === undefined
			? short((only.options ?? []).map(({ label }) => ({ label, answer: { answers: [{ picked: [label] }] } })))
			: [];
	}

	return [];
}

function short(answers: readonly QuickAnswer[]): readonly QuickAnswer[] {
	return answers.length <= MOST && answers.every(({ label }) => label.length <= LONGEST) ? answers : [];
}
