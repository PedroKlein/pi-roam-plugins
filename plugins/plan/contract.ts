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
	SessionId,
	type Static,
	str,
	viewer,
} from "@earendil-works/pi-roam/v1";
import { ConversationKey } from "@earendil-works/pi-roam/v1/harness";
import { messages } from "./messages.ts";
import { planPlugin } from "./plugin.ts";

const STEPS_MAX = 100;

const Title = str({ min: 1, max: 200 });

export const Note = str({ max: 2000 });

export const StepId = str({ min: 1, max: 40, pattern: "^[a-z0-9]+(-[a-z0-9]+)*$" });

const Request = str<RequestId>();

const Who = obj({ person: PersonId, name: str() });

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
});

export const StepStatus = oneOf("todo", "doing", "stuck", "done", "skipped");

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
});

/**
 * One step: `note` says how it goes, what is in the way, what came out or why it was skipped, by its status; `changed`
 * why it was added or edited later; `by` the conversation that took it; `request` what asked for it, `who` the one
 * person it is for (anyone here without), and `doneBy` the person who did it or said they can't.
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
});

/** A step's new status. */
export type Mark = Static<typeof Mark>;

const Edited = obj({ steps: Steps, withdraw: arr(Request) });

/** A plan after a write, and the requests to a person it made pointless. */
export type Edited = Static<typeof Edited>;

/** A plan: in a session its agent's own, in a place above shared by the sessions below. */
export const PlanKind = planPlugin.thing("plan", {
	version: 2,
	// A session's agents are at most Participant above it.
	make: { atLeast: participant },
	input: obj({ steps: arr(NewStep, { min: 1, max: STEPS_MAX }) }),
	state: { steps: Steps },
	methods: {
		mark: method(Mark, Edited),
		change: method(Change, Edited),
		comment: method(obj({ step: StepId, text: Note }), nul()),
		/** Agents only: notes the request that asks the person for a step; false when the step no longer needs one. */
		asked: method(obj({ step: StepId, request: Request }), bool()),
	},
	ticks: {
		read: { label: messages.message("tickRead"), gives: ["steps"], atLeast: viewer },
		edit: {
			label: messages.message("tickEdit"),
			gives: ["read", "mark", "change", "comment", "asked"],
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

export const Answered = obj({ title: str(), did: bool(), said: opt(str()), by: opt(Who) });

/** A person's answer to their step, as the conversation shows it. */
export type Answered = Static<typeof Answered>;

export const AnsweredEntry = planPlugin.entry<Answered>("answered");
