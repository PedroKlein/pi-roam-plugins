// What the facets share: the questions and their answers, the request that carries them, the entry the answers arrive
// as, the private Explain, and the agents' tool switch.
import {
	arr,
	bool,
	custom,
	described,
	first,
	int,
	invalid,
	type JsonValue,
	map,
	method,
	nul,
	obj,
	oneOf,
	opt,
	PersonId,
	participant,
	type RequestId,
	Server,
	Session,
	SessionId,
	type Static,
	str,
	union,
} from "@earendil-works/pi-roam/v1";
import { ConversationKey, toolSwitches } from "@earendil-works/pi-roam/v1/harness";
import { messages } from "./messages.ts";
import { askPlugin } from "./plugin.ts";
import { answerProblem, questionsTitle } from "./src/answers.ts";
import { voteOf, votesOf } from "./src/votes.ts";

const ListedFile = obj({
	path: described(
		str({ min: 1, max: 300 }),
		"Its path from the top of what you show, with / between folders. A folder's own line ends with /; folders on the " +
			"way to a file need none.",
	),
	change: opt(
		described(
			oneOf("new", "moved", "changed", "removed"),
			"Leave out for what stays as it is. Say in the note where a moved file was.",
		),
	),
	note: opt(described(str({ max: 120 }), "A few words on it: what goes in the folder, where a file came from.")),
});

export const Wireframe = obj({
	rows: described(
		arr(str({ min: 1, max: 200 }), { min: 1, max: 24 }),
		"The screen from top to bottom, as in CSS grid-template-areas: each row names its cells, separated by spaces, the " +
			'same number in every row. Repeat a name to make its part wider or taller, always a rectangle; "." is empty.',
	),
	parts: described(
		map(str({ max: 400 })),
		"The text of each part by its name in rows. The first line is its title. Each further line is a row in it, or a " +
			"button when written as [Save].",
	),
	phone: opt(described(bool(), "True for a phone's screen.")),
});

/** A rough drawing of a screen: a grid of named parts. */
export type Wireframe = Static<typeof Wireframe>;

const Picture = union([
	obj({
		files: described(
			arr(ListedFile, { min: 1, max: 150 }),
			"A file structure. Show the files that matter, and mark what changes.",
		),
	}),
	obj({
		diagram: described(
			str({ min: 1, max: 8000 }),
			"An architecture or flow, as Mermaid source without a code fence.",
		),
	}),
	obj({ wireframe: described(Wireframe, "A rough sketch of a screen: boxes and words, no colours.") }),
]);

/** What an option looks like: one of the three kinds the page draws itself. */
export type Picture = Static<typeof Picture>;

const Option = obj({
	label: described(str({ min: 1, max: 200 }), "Short name of the option. It is what comes back when picked."),
	description: opt(
		described(str({ max: 2000 }), "What picking it means and its trade-offs. Give one for every option."),
	),
	recommended: opt(described(bool(), "True on what you would pick; say why in the description.")),
	picture: opt(
		described(
			Picture,
			"What picking it looks like, shown beside the chat. For choices about a file structure, an architecture or a " +
				"screen. Give every option of the question the same kind, so they compare.",
		),
	),
});

export const Question = obj({
	label: described(str({ min: 1, max: 40 }), "One to three words naming the question: its tab and its answer line."),
	prompt: described(str({ min: 1, max: 1000 }), "The question, in one line."),
	type: described(
		oneOf("single", "multi", "text"),
		"single: exactly one option. multi: any number of options. text: a written answer, no options.",
	),
	context: opt(described(str({ max: 4000 }), "What the person needs to know to answer, if the chat doesn't say it.")),
	options: opt(described(arr(Option, { max: 12 }), "The options of a single or multi question.")),
});

/** One question of a form. */
export type Question = Static<typeof Question>;

export const Meanwhile = str({ max: 400 });

export const Decide = described(
	oneOf("first", "majority", "everyone"),
	"Whose answer counts. first, the default: whoever answers first. majority: everyone asked votes, until more than " +
		"half agree on every question or all have answered. everyone: everyone asked votes, until all have answered.",
);

const Input = obj({
	questions: arr(Question, { min: 1, max: 10 }),
	meanwhile: opt(Meanwhile),
	decide: opt(Decide),
	conversation: ConversationKey,
});

/** What a form asks, and in which conversation it was asked. */
export type AskInput = Static<typeof Input>;

const ANSWER_TEXT = str({ max: 20_000 });

const Answer = obj({
	answers: arr(obj({ picked: arr(str()), custom: opt(ANSWER_TEXT), notes: opt(map(ANSWER_TEXT)) }), { max: 10 }),
});

/** The answers to a form's questions, in their order: one left empty is not answered. `notes` are by option label. */
export type AskAnswer = Static<typeof Answer>;

const Votes = obj({ votes: int() });

/** The questions an agent raises, settled by the first answer or by a vote. */
export const Questions = askPlugin.request("questions", {
	version: 3,
	input: Input,
	answer: Answer,
	answeredBy: { atLeast: participant },
	resolve: (input) => {
		const vote = voteOf(input);

		return vote === undefined
			? first()
			: custom<AskAnswer, typeof Votes>((tally) => votesOf(input.questions, vote, tally), Votes);
	},
	tally: "after-answer",
	raisedBy: "agents",
	workerRaise: true,
	// Pi Roam's own notice carries no answer: the plugin's waiting task delivers it in full instead.
	notice: false,
	title: messages.message("requestTitle"),
	describe: ({ questions }) => questionsTitle(questions),
	validateAnswer: ({ questions }, answer) => {
		const problem = answerProblem(questions, answer);

		if (problem !== undefined) {
			throw invalid("args", problem);
		}
	},
	migrate: { input: (old: JsonValue) => old as AskInput, answer: (old: JsonValue) => old as AskAnswer },
});

const Answerer = obj({ person: PersonId, name: str(), answer: union([Answer, nul()]) });

/** Someone who answered a settled request; no `answer` when they declined. */
export type Answerer = Static<typeof Answerer>;

/** Who answered a settled request, for the worker that raised it. */
export const WhoAnswered = askPlugin.remote("who-answered", {
	version: 1,
	params: { session: SessionId },
	hostAddress: () => Server(),
	admission: obj({}),
	state: {},
	methods: { who: method(obj({ request: str<RequestId>() }), arr(Answerer)) },
});

const AnswerRow = obj({
	label: str(),
	answer: opt(str()),
	/** In a vote: what was picked, the most votes first, and by whom. */
	picks: opt(arr(obj({ answer: str(), by: arr(str()) }))),
	notes: arr(obj({ option: str(), note: str(), by: opt(str()) })),
});

export const Settled = obj({
	status: oneOf("resolved", "declined", "expired"),
	rows: arr(AnswerRow),
	/** Who answered or declined alone. None in a vote, or from before names were kept. */
	by: opt(obj({ person: PersonId, name: str() })),
});

/** How a form ended, as its entry in the conversation draws it: a row per question, `answer` absent when skipped. */
export type Settled = Static<typeof Settled>;

export const AnswersEntry = askPlugin.entry<Settled>("answers");

const EXPLAIN_TEXT = str({ max: 8000 });

export const ExplainArgs = obj({
	conversation: ConversationKey,
	question: Question,
	option: opt(str({ max: 200 })),
	turns: arr(obj({ ask: str({ max: 2000 }), answer: EXPLAIN_TEXT }), { max: 20 }),
	ask: opt(str({ max: 2000 })),
});

/** What to explain: a question or one of its options, after the `turns` so far, for a follow-up `ask` if there is one. */
export type ExplainArgs = Static<typeof ExplainArgs>;

const Explained = union([obj({ text: EXPLAIN_TEXT }), obj({ error: str() })]);

/** An explanation, or why there is none. */
export type Explained = Static<typeof Explained>;

/** Explains a question in private: nothing of it enters the conversation. Needs Send, as it spends the session's model. */
export const Explain = askPlugin.remote("explain", {
	version: 1,
	params: { session: SessionId },
	hostAddress: ({ session }) => Session({ session }),
	admission: obj({}),
	state: {},
	methods: { explain: method(ExplainArgs, Explained) },
	ticks: { send: { gives: ["explain"] } },
});

export const TOOL_SWITCHES = ["ask"] as const;

/** Whether the agents of a place get the tool. */
export const ToolsKind = askPlugin.thing("tools", toolSwitches(TOOL_SWITCHES, "Ask"));
