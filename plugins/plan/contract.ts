// What the facets share: a plan and its steps, the request that carries a person's step, and the entry their answer
// arrives as.
import {
	arr,
	bool,
	described,
	type IdOf,
	int,
	method,
	nul,
	obj,
	oneOf,
	opt,
	PersonId,
	participant,
	type RequestId,
	Server,
	SessionId,
	type Static,
	str,
	union,
	viewer,
	whileFollowed,
} from "@earendil-works/pi-roam/v1";
import { ConversationKey } from "@earendil-works/pi-roam/v1/harness";
import { messages } from "./messages.ts";
import { planPlugin } from "./plugin.ts";

const STEPS_MAX = 100;

const PARTS_MAX = 500;

const Title = str({ min: 1, max: 200 });

export const Note = str({ max: 2000 });

export const StepId = str({ min: 1, max: 40, pattern: "^[a-z0-9]+(-[a-z0-9]+)*$" });

const PartName = str({ max: 120 });

const Call = str({ min: 1, max: 2000 });

const Request = str<RequestId>();

export const Who = obj({ person: PersonId, name: str() });

/** A person, with the name they had then. */
export type Who = Static<typeof Who>;

const Asked = str({ min: 1, max: 200 });

const After = arr(StepId, { max: STEPS_MAX });

export const NewStep = obj({
	id: described(StepId, "Your short name for the step, in kebab case. Other steps and calls refer to it."),
	title: described(Title, "What gets done, in a few words."),
	detail: opt(described(Note, "What someone doing the step needs to know, if the title doesn't say it.")),
	doneWhen: opt(described(Note, "The check that tells the step is done.")),
	after: opt(described(After, "Ids of the steps that must be done first.")),
	yours: opt(described(bool(), "True for a step only a person can do. The people here are asked once it is free.")),
	who: opt(described(Asked, "The one person who should do it, by name. They alone are asked.")),
	review: opt(
		described(
			bool(),
			"True where a script waits for a person to look at what came out: they say Go on or Send back. Makes it `yours`.",
		),
	),
});

/** A step as an agent or a person writes it. */
export type NewStep = Static<typeof NewStep>;

const StepEdit = obj({
	id: StepId,
	title: opt(Title),
	detail: opt(Note),
	doneWhen: opt(Note),
	after: opt(After),
	yours: opt(bool()),
	who: opt(Asked),
	review: opt(bool()),
});

export const StepStatus = oneOf("todo", "doing", "stuck", "done", "skipped");

const PartStatus = oneOf("todo", "doing", "stuck", "done");

const Part = obj({
	name: PartName,
	status: PartStatus,
	round: int({ min: 1 }),
	agent: str({ min: 1, max: 200 }),
	call: Call,
	script: Call,
	note: opt(Note),
	startedAt: opt(int()),
	endedAt: opt(int()),
});

/**
 * One subagent's share of a step: `agent` is the subagent's name, `call` the tool call that started it and `script` the
 * script that call is from. An empty `name` is the whole step, done by one subagent.
 */
export type Part = Static<typeof Part>;

const Step = obj({
	id: StepId,
	title: Title,
	detail: opt(Note),
	doneWhen: opt(Note),
	after: After,
	yours: bool(),
	who: opt(Who),
	status: StepStatus,
	note: opt(Note),
	changed: opt(Note),
	by: opt(obj({ session: SessionId, conversation: ConversationKey })),
	startedAt: opt(int()),
	endedAt: opt(int()),
	comments: arr(obj({ text: Note, at: int(), by: opt(Who) }), { max: 50 }),
	request: opt(Request),
	doneBy: opt(Who),
	review: opt(bool()),
	round: opt(int({ min: 1 })),
	of: opt(int({ min: 1 })),
	parts: opt(arr(Part, { max: PARTS_MAX })),
	sentBack: opt(obj({ text: Note, at: int(), by: opt(Who) })),
});

/**
 * One step: `note` says how it goes, what is in the way, what came out or why it was skipped, by its status; `changed`
 * why it was added or edited later; `by` the conversation that took it; `request` what asked for it, `who` the one
 * person it is for (anyone here without), and `doneBy` the person who did it or said they can't. A script's step has
 * `parts`, at least `of` in each `round`; its `review` step holds what a person wrote when they `sentBack` the work.
 */
export type Step = Static<typeof Step>;

export const Steps = arr(Step, { max: STEPS_MAX });

export const CHANGES = {
	add: opt(arr(NewStep, { max: STEPS_MAX })),
	edit: opt(arr(StepEdit, { max: STEPS_MAX })),
	skip: opt(arr(StepId, { max: STEPS_MAX })),
};

const Change = obj({ ...CHANGES, why: opt(Note) });

/** A change to a plan's steps. */
export type Change = Static<typeof Change>;

const Mark = obj({
	step: StepId,
	status: StepStatus,
	note: opt(Note),
	conversation: opt(ConversationKey),
	part: opt(PartName),
});

/** A step's new status. */
export type Mark = Static<typeof Mark>;

const Edited = obj({ steps: Steps, withdraw: arr(Request) });

/** A plan after a write, and the requests to a person it made pointless. */
export type Edited = Static<typeof Edited>;

export const Script = obj({ call: Call, source: str({ max: 200_000 }), at: int() });

/** The script that runs a plan, as its agent wrote it; `call` names its run. */
export type Script = Static<typeof Script>;

const Begin = obj({
	step: StepId,
	part: PartName,
	of: opt(int({ min: 1, max: PARTS_MAX })),
	agent: str({ min: 1, max: 200 }),
	call: Call,
	script: Call,
	conversation: ConversationKey,
	source: opt(str({ max: 200_000 })),
});

/** A part of a step that a script gives to a subagent. */
export type Begin = Static<typeof Begin>;

const PartMark = obj({ step: StepId, call: Call, status: PartStatus, note: opt(Note) });

/** How the part of a call goes. */
export type PartMark = Static<typeof PartMark>;

/** A plan: in a session its agent's own, in a place above shared by the sessions below. */
export const PlanKind = planPlugin.thing("plan", {
	version: 3,
	// A session's agents are at most Participant above it.
	make: { atLeast: participant },
	input: obj({ steps: arr(NewStep, { min: 1, max: STEPS_MAX }) }),
	state: { steps: Steps, script: union([Script, nul()]) },
	methods: {
		mark: method(Mark, Edited),
		change: method(Change, Edited),
		comment: method(obj({ step: StepId, text: Note }), nul()),
		/** Agents only: notes the request that asks the person for a step; false when the step no longer needs one. */
		asked: method(obj({ step: StepId, request: Request }), bool()),
		/** Agents only: a script's part of a step is about to start. */
		begin: method(Begin, Edited),
		/** Agents only: says how a script's part goes; the step ends with its last part. */
		part: method(PartMark, Edited),
		/** Agents only: a script waits for a person at this step with `request`, instead of any request before it. */
		review: method(obj({ step: StepId, request: Request }), Edited),
		/** Agents only: the person sent the work before this step back. */
		sendBack: method(obj({ step: StepId, request: Request, text: Note }), Edited),
	},
	ticks: {
		read: { label: messages.message("tickRead"), gives: ["steps", "script"], atLeast: viewer },
		edit: {
			label: messages.message("tickEdit"),
			gives: ["read", "mark", "change", "comment", "asked", "begin", "part", "review", "sendBack"],
			atLeast: participant,
		},
	},
});

export const PlanView = planPlugin.view("plan");

/** A plan's id. */
export type PlanId = IdOf<typeof PlanKind>;

export const PlanId = str<PlanId>();

const StepAnswer = obj({ did: bool(), said: opt(Note) });

/** What a person says of their step: done or not possible, and what came out or why. */
export type StepAnswer = Static<typeof StepAnswer>;

const StepAsk = obj({
	title: Title,
	detail: opt(Note),
	doneWhen: opt(Note),
	holds: arr(Title),
});

/** A step as its person is asked for it; `holds` names the steps that wait for it. */
export type StepAsk = Static<typeof StepAsk>;

/** A step only a person can do. */
export const YourStep = planPlugin.request("your-step", {
	version: 1,
	input: StepAsk,
	answer: StepAnswer,
	answeredBy: { atLeast: participant },
	raisedBy: "agents",
	workerRaise: true,
	// The plugin's waiting task writes the answer into the plan and tells the agent.
	notice: false,
	title: messages.message("yourStep"),
	describe: ({ title }) => title,
});

const ReviewAnswer = obj({ go: bool(), said: opt(Note) });

/** What a person says of the work so far: go on, or work on it again, and what to change. */
export type ReviewAnswer = Static<typeof ReviewAnswer>;

const ReviewAsk = obj({ title: Title, about: opt(Note), next: arr(Title) });

/** A review as the person is asked for it: `about` what came out, `next` the steps that start if they go on. */
export type ReviewAsk = Static<typeof ReviewAsk>;

/** A script waits here for a person's look at the work. */
export const Review = planPlugin.request("review", {
	version: 1,
	input: ReviewAsk,
	answer: ReviewAnswer,
	answeredBy: { atLeast: participant },
	raisedBy: "agents",
	workerRaise: true,
	// The waiting script gets the answer.
	notice: false,
	title: messages.message("yourStep"),
	describe: ({ title }) => title,
});

export const Answered = obj({ title: str(), did: bool(), said: opt(str()), by: opt(Who) });

/** A person's answer to their step, as the conversation shows it. */
export type Answered = Static<typeof Answered>;

export const AnsweredEntry = planPlugin.entry<Answered>("answered");

const TemplatePart = obj({ name: str({ min: 1, max: 120 }), task: Note });

const TemplateStep = obj({
	id: StepId,
	title: Title,
	detail: opt(Note),
	doneWhen: opt(Note),
	after: opt(After),
	yours: opt(bool()),
	agents: opt(obj({ parts: opt(arr(TemplatePart, { min: 1, max: 20 })), from: opt(StepId) })),
});

/**
 * A step of a template. `agents` gives it to subagents: one for the step, one for each of its `parts`, or one for each
 * name that step `from` answered. A step without them is its agent's own, or a person's when it is `yours`.
 */
export type TemplateStep = Static<typeof TemplateStep>;

export const Template = obj({
	title: Title,
	about: str({ max: 300 }),
	steps: arr(TemplateStep, { min: 1, max: STEPS_MAX }),
});

/** Steps to follow again and again. */
export type Template = Static<typeof Template>;

const KeptTemplate = obj({ id: str({ min: 1, max: 100 }), template: Template, mine: bool() });

/** A template somebody saved in this Pi; `mine` for who reads it. */
export type KeptTemplate = Static<typeof KeptTemplate>;

/** The templates people saved, for everyone in this Pi and their agents. */
export const Templates = planPlugin.remote("templates", {
	version: 1,
	params: {},
	hostAddress: () => Server(),
	admission: obj({ person: opt(PersonId) }),
	state: { kept: whileFollowed(arr(KeptTemplate)) },
	methods: {
		/** People only: saves a template; one of theirs with the same title is replaced. */
		keep: method(Template, nul()),
		/** Only who saved it can remove it. */
		remove: method(obj({ id: str() }), nul()),
	},
});
