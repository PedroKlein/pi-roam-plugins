// What the facets share: a routine and its parts, the interfaces other plugins add kinds of parts through, the cards
// about one, a template of one, and a session's wake-up.
import {
	admin,
	arr,
	bool,
	defineSummary,
	editor,
	type IdOf,
	int,
	lit,
	method,
	nul,
	num,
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
	type ThingId,
	TypedPath,
	union,
	viewer,
	type WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { Location, ModelChoice } from "@earendil-works/pi-roam/v1/harness";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import { messages } from "./messages.ts";
import { routinesPlugin } from "./plugin.ts";
import { DAYS } from "./src/when-words.ts";

/** The most a run is told of what started it. */
export const TEXT_MAX = 8000;
const PROMPT_MAX = 20_000;
export const REPORT_MAX = 8000;
const BLANKS_MAX = 20;
const Name = str({ min: 1, max: 100 });
const Thing = str<ThingId>();
const Place = str<WorkspaceId>();
const RunId = str({ min: 1, max: 100 });

const Time = str({ pattern: "^([01][0-9]|2[0-3]):[0-5][0-9]$" });

const Weekday = oneOf(...DAYS);

export type Day = Static<typeof Weekday>;

export const When = union([
	obj({ kind: lit("weekly"), days: arr(Weekday, { min: 1, max: 7 }), at: Time }),
	obj({ kind: lit("monthly"), day: int({ min: 1, max: 31 }), at: Time }),
	obj({ kind: lit("every"), minutes: int({ min: 5, max: 1440 }) }),
	obj({ kind: lit("once"), date: str({ pattern: "^\\d{4}-\\d{2}-\\d{2}$" }), at: Time }),
]);

/** When a schedule comes round. A month without the `day` takes its last. */
export type When = Static<typeof When>;

const Zone = str({ min: 1, max: 60 });

const Times = obj({ when: When, zone: Zone });

const Start = obj({
	/** Tells it from the trigger's other starts: one seen before starts nothing. */
	key: str({ min: 1, max: 200 }),
	title: str({ max: 200 }),
	/** What happened, for the run. */
	text: str({ max: TEXT_MAX }),
});

/** What starts a run. */
export type Start = Static<typeof Start>;

const Key = str({ pattern: "^[a-z][a-z0-9_]{0,29}$" });
const Value = str({ max: 2000 });

export const Values = arr(obj({ key: Key, value: Value }), { max: BLANKS_MAX });

/** What a run has for the blanks of its routine. */
export type Values = Static<typeof Values>;

export const Blank = obj({
	/** `{{key}}` in what an agent is told; `$key` in a command. */
	key: Key,
	label: str({ min: 1, max: 80 }),
	/** Empty: none yet, and nothing runs without one. */
	value: Value,
	/** None: any text. */
	choices: arr(str({ min: 1, max: 200 }), { max: 20 }),
	/** Whoever starts a run says it each time; the rest takes `value`. */
	ask: bool(),
});

/** What a routine leaves open, for whoever uses it to fill in. */
export type Blank = Static<typeof Blank>;

/** What starts a routine. The routine asks it `look`, at `again` at the latest, and starts a run for each start. */
export const Trigger = routinesPlugin.interface("trigger", {
	version: 1,
	state: { label: str() },
	methods: {
		/** What happened after `since` up to `now`, and when to ask again (0: never by itself). */
		look: method(obj({ since: int(), now: int() }), obj({ starts: arr(Start, { max: 20 }), again: int() })),
	},
	ticks: { read: { label: messages.message("tickRead"), gives: ["label", "look"], atLeast: viewer } },
});

export const Level = oneOf("read", "edit", "commands");

/** What a run may do on the machine: read files, also write them, also run commands. */
export type Level = Static<typeof Level>;

const Note = str({ max: 300 });

const Said = obj({ result: oneOf("done", "nothing", "failed"), note: Note, report: str({ max: REPORT_MAX }) });

/** The end that a run's agent called itself. */
export type Said = Static<typeof Said>;

const Followed = obj({
	state: oneOf("running", "asks", "done", "nothing", "failed", "stopped"),
	note: str(),
	/** What people read of it, when that is more than the note. */
	report: opt(str({ max: REPORT_MAX })),
	cost: num({ min: 0 }),
	/** Where it works now, when that isn't where it began: only there its agent may say how it went. */
	session: opt(union([SessionId, nul()])),
	/** What that session may do, when the routine doesn't say it for the whole run. */
	level: opt(Level),
	/** What it is at, when it does several things. */
	step: opt(str()),
	/** It waits for a yes, which may take days. */
	approval: opt(bool()),
});

/** How a run's work goes; `asks` waits for a person. */
export type Followed = Static<typeof Followed>;

/**
 * What a routine does. Several runs may go on at the same time. `at` is where a run works; none: where new sessions of
 * the place do. `begin` may be called again with the same `run` after a crash, and then does nothing twice.
 * `follow` tells how it goes; `said` is the end that its agent called: the work isn't over before its
 * session is, and ends like that. Only the server calls these: a kind that does something as `person` refuses every
 * other caller.
 */
export const Work = routinesPlugin.interface("work", {
	version: 4,
	state: { label: str() },
	methods: {
		begin: method(
			obj({ run: RunId, title: str(), text: str(), person: PersonId, values: Values, at: union([Location, nul()]) }),
			obj({ session: union([SessionId, nul()]) }),
		),
		follow: method(obj({ run: RunId, said: union([Said, nul()]) }), Followed),
		halt: method(obj({ run: RunId })),
	},
	ticks: {
		read: { label: messages.message("tickRead"), gives: ["label"], atLeast: viewer },
		work: {
			label: messages.message("tickWork"),
			gives: ["read", "begin", "follow", "halt"],
			atLeast: editor,
			for: "people",
		},
	},
});

/**
 * What has to hold before a run starts by itself. The routine asks each one it has when something starts a run; a start
 * that is held back is gone, until its trigger brings the next. A run a person starts goes in any case, and is told the
 * same. Only the server calls these: a kind that does something as `person` refuses every other caller.
 */
export const Condition = routinesPlugin.interface("condition", {
	version: 4,
	state: { label: str() },
	methods: {
		/** Whether to go, and what the run is told. One that can't tell throws, and the run counts as failed. */
		ask: method(
			obj({ run: RunId, person: PersonId, values: Values, at: union([Location, nul()]) }),
			obj({ go: bool(), text: str({ max: TEXT_MAX }) }),
		),
		/** The run ended; when it went `well`, what it was told is dealt with. */
		settled: method(obj({ run: RunId, well: bool() })),
	},
	ticks: {
		read: { label: messages.message("tickRead"), gives: ["label"], atLeast: viewer },
		work: { label: messages.message("tickWork"), gives: ["read", "ask", "settled"], atLeast: editor, for: "people" },
	},
});

export const Checking = obj({
	/** A run starts only when this prints something. */
	command: str({ min: 1, max: 2000 }),
	/** Only when it prints something else than for the last run that went well. */
	changed: bool(),
});

/** What a check runs. */
export type Checking = Static<typeof Checking>;

export const Last = obj({ at: int(), said: oneOf("none", "go", "nothing", "failed"), note: str() });

/** What a check said last, and when. */
export type Last = Static<typeof Last>;

/** A check: a command on the machine, run before each run. */
export const Check = routinesPlugin.thing("check", {
	implements: Condition,
	version: 4,
	make: { atLeast: editor, for: "people" },
	state: { checking: Checking, last: Last },
	methods: { setChecking: method(Checking) },
	ticks: {
		see: { label: messages.message("tickRead"), gives: ["read", "checking", "last"], atLeast: viewer },
		edit: { label: messages.message("tickEdit"), gives: ["see", "setChecking"], atLeast: editor, for: "people" },
	},
	input: Checking,
});

/** A schedule: every so often, days at a time, a day of the month, or once. */
export const Schedule = routinesPlugin.thing("schedule", {
	implements: Trigger,
	version: 1,
	make: { atLeast: editor },
	state: { times: Times },
	methods: { setTimes: method(Times) },
	ticks: {
		see: { label: messages.message("tickRead"), gives: ["read", "times"], atLeast: viewer },
		edit: { label: messages.message("tickEdit"), gives: ["see", "setTimes"], atLeast: editor, for: "people" },
	},
	input: Times,
});

export const Happening = union([
	/** Of the sessions in the routine's place and below, but no run of a routine and nothing private. */
	obj({ kind: lit("session"), is: oneOf("done", "failed", "asks") }),
	/** Another routine's run: `ended` is however it went. */
	obj({ kind: lit("routine"), routine: Place, is: oneOf("ended", "done", "failed") }),
]);

/** What happens in Roam that starts a routine. */
export type Happening = Static<typeof Happening>;

/** Something that happens in Roam. */
export const RoamEvent = routinesPlugin.thing("event", {
	implements: Trigger,
	version: 1,
	make: { atLeast: editor, for: "people" },
	state: { happening: Happening },
	methods: {
		setHappening: method(Happening),
		/** The server only: sees what happened, for the next look; when to come back. */
		step: method(obj({}), int()),
	},
	ticks: {
		see: { label: messages.message("tickRead"), gives: ["read", "happening"], atLeast: viewer },
		edit: { label: messages.message("tickEdit"), gives: ["see", "setHappening"], atLeast: editor, for: "people" },
		serve: { label: messages.message("tickWork"), gives: ["read", "step"], atLeast: admin, for: "people" },
	},
	input: Happening,
});

export const Watched = union([
	/** Asked for every minute with the `gh` of the person the routine runs as. */
	obj({
		kind: lit("github"),
		/** `owner/name`, which may hold blanks; empty for the one the routine's folder is a clone of. */
		repo: str({ max: 200 }),
		/** `changed`: opened, or with new commits. */
		is: oneOf("opened", "changed", "review", "issue", "check"),
		label: opt(str({ min: 1, max: 100 })),
		/** What a pull request goes into, or a check ran on. */
		branch: opt(str({ min: 1, max: 200 })),
	}),
	/** Each new line that a command prints. */
	obj({
		kind: lit("lines"),
		command: str({ min: 1, max: 2000 }),
		minutes: int({ min: 1, max: 1440 }),
	}),
]);

/** What a routine looks at from time to time: each new thing there starts a run. */
export type Watched = Static<typeof Watched>;

/** Something outside of Roam that is looked at from time to time. What is there at first starts nothing. */
export const Watch = routinesPlugin.thing("watch", {
	implements: Trigger,
	version: 1,
	make: { atLeast: editor, for: "people" },
	state: { watched: Watched },
	methods: {
		setWatched: method(Watched),
		/** The server only: looks, for the routine's next step; when to come back. */
		step: method(obj({}), int()),
	},
	ticks: {
		see: { label: messages.message("tickRead"), gives: ["read", "watched"], atLeast: viewer },
		edit: { label: messages.message("tickEdit"), gives: ["see", "setWatched"], atLeast: editor, for: "people" },
		serve: { label: messages.message("tickWork"), gives: ["read", "step"], atLeast: admin, for: "people" },
	},
	input: Watched,
});

const TASK = {
	prompt: str({ min: 1, max: PROMPT_MAX }),
	/** How often an agent that stops without saying it is done is told to go on: 1 is once through. */
	rounds: int({ min: 1, max: 50 }),
	/** None: what new sessions there start with. */
	model: opt(ModelChoice),
};

const Task = obj(TASK);

/** An agent: a run is a new session in the routine that gets the prompt. */
export const Agent = routinesPlugin.thing("agent", {
	implements: Work,
	version: 4,
	make: { atLeast: editor },
	state: { task: Task },
	methods: { setTask: method(Task) },
	ticks: {
		see: { label: messages.message("tickRead"), gives: ["read", "task"], atLeast: viewer },
		edit: { label: messages.message("tickEdit"), gives: ["see", "setTask"], atLeast: editor, for: "people" },
	},
	input: Task,
});

const Command = str({ min: 1, max: 4000 });

export const Printed = obj({
	run: str(),
	state: oneOf("none", "running", "done", "failed"),
	note: str(),
	text: str(),
});

/** What a command printed in its newest run, and how that went. */
export type Printed = Static<typeof Printed>;

/** A command instead of an agent: it runs as the person the routine runs as, and no model is asked. */
export const CommandLine = routinesPlugin.thing("command", {
	implements: Work,
	version: 3,
	make: { atLeast: editor, for: "people" },
	state: { command: str(), printed: Printed },
	methods: { setCommand: method(obj({ command: Command })) },
	ticks: {
		see: { label: messages.message("tickRead"), gives: ["read", "command", "printed"], atLeast: viewer },
		edit: { label: messages.message("tickEdit"), gives: ["see", "setCommand"], atLeast: editor, for: "people" },
	},
	input: obj({ command: Command }),
});

const StepName = str({ min: 1, max: 100 });

const Back = {
	/** The earlier step that the work goes back to when this one doesn't find it good; without: the run failed. */
	back: opt(StepName),
	/** How often it may send back in one run; 3 without. */
	times: opt(int({ min: 1, max: 20 })),
};

export const Step = union([
	obj({
		kind: lit("agent"),
		name: StepName,
		prompt: str({ max: PROMPT_MAX }),
		rounds: opt(TASK.rounds),
		model: TASK.model,
		/** Without: what the routine's runs may do. */
		level: opt(Level),
		...Back,
	}),
	/** An error code means that it isn't good. */
	obj({ kind: lit("command"), name: StepName, command: str({ max: 4000 }), ...Back }),
	/** Waits in the Inbox for a yes. A person may send back as often as they like. */
	obj({ kind: lit("approval"), name: StepName, back: Back.back }),
]);

/** One of the things that a run does one after the other. */
export type Step = Static<typeof Step>;

export const StepsList = arr(Step, { max: 12 });

export const MARK = {
	name: str(),
	/** Its place in the list of steps, from 0. */
	at: int(),
	kind: oneOf("agent", "command", "approval"),
	/** `back`: it sent the work back. */
	state: oneOf("running", "asks", "done", "nothing", "back", "failed", "stopped"),
	session: union([SessionId, nul()]),
	note: str(),
	cost: num({ min: 0 }),
};

export const Mark = obj(MARK);

/** How one step of a run went, or goes. A step that is done again has one for each time. */
export type Mark = Static<typeof Mark>;

export const Walk = obj({ run: str(), of: int(), marks: arr(Mark) });

/** The steps of a run so far, the first one first. */
export type Walk = Static<typeof Walk>;

/** Several steps instead of one agent or command. A run keeps the steps that it started with. */
export const Steps = routinesPlugin.thing("steps", {
	implements: Work,
	version: 1,
	make: { atLeast: editor, for: "people" },
	state: { steps: StepsList, walks: arr(Walk) },
	methods: { setSteps: method(obj({ steps: StepsList })) },
	ticks: {
		see: { label: messages.message("tickRead"), gives: ["read", "steps", "walks"], atLeast: viewer },
		edit: { label: messages.message("tickEdit"), gives: ["see", "setSteps"], atLeast: editor, for: "people" },
	},
	input: obj({ steps: StepsList }),
});

const Allowed = {
	level: Level,
	/** Other tools by name; a name that ends in `*` stands for all that start so. */
	tools: arr(str({ min: 1, max: 200 }), { max: 100 }),
	bans: arr(str({ min: 1, max: 200 }), { max: 100 }),
	memory: bool(),
};

const Limits = {
	minutes: int({ min: 1, max: 1440 }),
	dollars: num({ min: 0.01, max: 1000 }),
	/** Failures in a row before it pauses itself. */
	failures: int({ min: 1, max: 20 }),
};

const News = oneOf("news", "always", "failed");

export const Tells = obj({
	/** The Inbox is that of the person it runs as; a session's agents get a message and go on with it. */
	to: union([
		obj({ kind: lit("nobody") }),
		obj({ kind: lit("inbox") }),
		obj({ kind: lit("session"), session: SessionId }),
	]),
	/** `news`: whenever there was something to do, and something to say about it. */
	when: News,
});

/** Who hears what came out of a run. */
export type Tells = Static<typeof Tells>;

const Used = {
	blanks: arr(Blank, { max: BLANKS_MAX }),
	tells: Tells,
	/** Agents of its place may start a run, as whom it runs as. */
	callable: bool(),
	/** Why it needs what it may use. */
	needs: str({ max: 500 }),
	/** How many runs may go on at the same time: one, without. */
	atOnce: opt(int({ min: 1, max: 10 })),
	/** Each run works in a git worktree of its own. */
	apart: opt(bool()),
	/** Where its runs, checks and watches work; without: where new sessions of its place do. */
	at: opt(Location),
};

export const LIMITS = { minutes: 30, dollars: 1, failures: 3 } as const;

export const Setup = obj({ ...Allowed, ...Limits, ...Used });

/** What a routine's runs may use, its limits, and how it is used. */
export type Setup = Static<typeof Setup>;

export const UNUSED = {
	blanks: [],
	tells: { to: { kind: "nobody" }, when: "news" },
	callable: false,
	needs: "",
} satisfies Partial<Setup>;

export const LEAST: Setup = { level: "read", tools: [], bans: [], memory: false, ...LIMITS, ...UNUSED };

export const Copy = obj({
	at: Location,
	/** The repository it is a worktree of. */
	top: str(),
	tree: str(),
	branch: str(),
	/** It stays, since it has changes that are in no commit. */
	left: bool(),
});

/** A run's own copy of the code. */
export type Copy = Static<typeof Copy>;

export const Run = obj({
	run: RunId,
	/** The trigger that started it; none for one a person started. */
	trigger: union([Thing, nul()]),
	key: str(),
	why: str(),
	/** What happened, until the run has it. */
	text: str(),
	state: oneOf("waiting", "starting", "running", "asks", "done", "nothing", "failed", "stopped"),
	/** Where it works now. */
	session: union([SessionId, nul()]),
	/** All that it worked in, when it does several steps, with what each may do when the routine doesn't say it. */
	sessions: opt(arr(obj({ session: SessionId, level: opt(Level) }))),
	step: opt(str()),
	approval: opt(bool()),
	startedAt: int(),
	endedAt: int(),
	/** How long it worked, and how long it waited for people. A machine asleep counts for neither. */
	workedMs: int(),
	askedMs: int(),
	note: str(),
	/** The end the run called itself. */
	said: union([oneOf("done", "nothing", "failed"), nul()]),
	cost: num({ min: 0 }),
	/** What whoever started it said for the blanks that are asked for. */
	values: Values,
	/** The session whose agent started it, which is told how it ends. */
	asker: union([SessionId, nul()]),
	/** What people read of it, until they are told. */
	report: str(),
	/** Whoever hears of its end has heard. */
	told: bool(),
	/** When it was looked at last. */
	followedAt: int(),
	copy: union([Copy, nul()]),
	/** Of its own copy; empty without one, and once it went without a commit. */
	branch: str(),
});

/** One run of a routine, waiting, under way or ended. */
export type Run = Static<typeof Run>;

export const PausedWhy = oneOf("failures", "person");

/** Why a routine paused itself: failures in a row, or the person it ran as may no longer. */
export type PausedWhy = Static<typeof PausedWhy>;

const Who = obj({ person: PersonId, name: str() });

/** A person, with the name they had then. */
export type Who = Static<typeof Who>;

export const Status = obj({
	on: bool(),
	/** Who its runs work as, and with whose access to the machine. */
	as: Who,
	paused: union([obj({ why: PausedWhy, request: union([str<RequestId>(), nul()]) }), nul()]),
	next: int(),
	starts: arr(obj({ thing: Thing, label: str() })),
	does: arr(obj({ thing: Thing, label: str() })),
});

/** Whether a routine is on, whose it is, and its parts in words. */
export type Status = Static<typeof Status>;

export const RoutineView = routinesPlugin.view("routine");

const RoutineSummary = defineSummary({
	version: 1,
	schema: obj({
		rules: Thing,
		on: bool(),
		when: str(),
		next: int(),
		/** `paused` is by itself: one a person turned off is only not `on`. */
		state: oneOf("none", "waiting", "running", "asks", "done", "nothing", "failed", "stopped", "paused"),
		note: str(),
		at: int(),
		person: PersonId,
		name: str(),
	}),
	fields: ["next"],
});

/** What a list shows of a routine. */
export type RoutineSummary = Static<typeof RoutineSummary.schema>;

/** Without: off, with the least a run may use. */
const RoutineInput = obj({ setup: opt(Setup), on: opt(bool()) });

/** A routine: a place whose things say when it starts and what it does, and whose sessions are its runs. */
export const Routine = routinesPlugin.workspace("routine", {
	leaf: false,
	// Its maker is who it runs as, so a person's: an agent drafts one.
	make: { atLeast: editor, for: "people" },
	input: RoutineInput,
	summary: RoutineSummary,
});

/** Every routine a person may see below a place. */
export const AllRoutines = routinesPlugin.selection("all", {
	kinds: [Routine],
	depth: "below",
	sort: [{ by: "where", dir: "asc" }],
});

/** The sessions of a place, the ones that changed last first. */
export const SessionsHere = routinesPlugin.selection("sessions-here", {
	kinds: [SessionWorkspace],
	depth: "below",
	sort: [{ by: "touchedAt", dir: "desc" }],
});

/** A routine's fixed part: whether it is on, what its runs may use, its notes and its runs. */
export const Rules = routinesPlugin.thing("rules", {
	version: 5,
	state: { status: Status, setup: Setup, notes: str(), runs: arr(Run) },
	methods: {
		setSetup: method(Setup),
		turn: method(obj({ on: bool() })),
		takeOver: method(obj({})),
		remember: method(obj({ notes: str({ max: 4000 }) })),
		/** `trying`: from "Try it once" on a draft. */
		runNow: method(obj({ trying: opt(bool()), values: opt(Values) })),
		halt: method(obj({ run: RunId })),
		/** A run's own agents only: what it came to. */
		finish: method(
			obj({
				result: oneOf("done", "nothing", "failed"),
				note: Note,
				report: opt(str({ max: REPORT_MAX })),
			}),
		),
		/** The server only: a run an agent of `session` asked for. */
		called: method(obj({ session: SessionId, name: str(), values: Values })),
		/** The server only: starts, follows and ends runs; when to come back (0: not by itself). */
		step: method(obj({}), int()),
	},
	ticks: {
		read: { label: messages.message("tickRead"), gives: ["status", "setup", "notes", "runs"], atLeast: viewer },
		own: {
			label: messages.message("tickOwn"),
			gives: ["read", "remember", "finish"],
			atLeast: participant,
			for: "agents",
		},
		run: {
			label: messages.message("tickRun"),
			gives: ["read", "runNow", "halt"],
			atLeast: participant,
			for: "people",
		},
		edit: {
			label: messages.message("tickEdit"),
			gives: ["run", "setSetup", "turn", "takeOver", "remember"],
			atLeast: editor,
			for: "people",
		},
		serve: { label: messages.message("tickWork"), gives: ["read", "step", "called"], atLeast: admin, for: "people" },
	},
	input: obj({ setup: Setup, on: bool(), person: PersonId }),
});

/** The id of a routine's rules. */
export type RulesId = IdOf<typeof Rules>;

export const Starting = union([When, Happening, Watched]);

/** One way a routine starts: at a time, when something happens, or for something new somewhere else. */
export type Starting = Static<typeof Starting>;

const STARTS_MAX = 10;

const Draft = obj({
	place: Place,
	/** The routine it changes; none for a new one. */
	routine: opt(Place),
	name: Name,
	/** None: only by a press, or by its other triggers. */
	starts: arr(Starting, { max: STARTS_MAX }),
	/** Of the times it starts at. */
	zone: Zone,
	/** None: every start becomes a run. */
	check: opt(Checking),
	...TASK,
	/** Empty for a command. */
	prompt: str({ max: PROMPT_MAX }),
	/** Instead of an agent. */
	command: opt(Command),
	/** Instead of an agent or a command. */
	steps: opt(StepsList),
	...Allowed,
	...Limits,
	...Used,
});

/** A routine as an agent or a person writes it. */
export type Draft = Static<typeof Draft>;

type OldDraft = Omit<Draft, keyof typeof Used | "starts"> & {
	readonly starts?: Draft["starts"];
	readonly when?: When;
	readonly on?: Happening;
};

/** A draft from before version 3, when a routine had one start. */
function newerDraft({ when, on, starts, ...rest }: OldDraft): Draft {
	return { ...UNUSED, ...rest, starts: starts ?? [when, on].filter((start) => start !== undefined) };
}

const DraftAnswer = obj({
	/** `once` runs it one time and leaves it off; `keep` leaves it on or off as it is. */
	how: oneOf("on", "once", "keep"),
	draft: Draft,
});

export type DraftAnswer = Static<typeof DraftAnswer>;

/** An agent's draft: whoever turns it on is who the routine runs as. */
export const NewRoutine = routinesPlugin.request("new", {
	version: 7,
	input: Draft,
	answer: DraftAnswer,
	answeredBy: { atLeast: editor },
	raisedBy: "agents",
	workerRaise: true,
	// The plugin's waiting task makes the routine and tells the agent.
	notice: false,
	title: messages.message("draftTitle"),
	describe: ({ name }) => name,
	migrate: {
		input: (old) => newerDraft(old as OldDraft),
		answer: (old) => {
			const { how, draft } = old as unknown as { how: DraftAnswer["how"]; draft: OldDraft };

			return { how, draft: newerDraft(draft) };
		},
	},
	validateAnswer: (input, { draft }) => {
		if (draft.place !== input.place || draft.routine !== input.routine) {
			throw new Error("A draft stays in its place.");
		}
	},
});

const Stop = obj({
	routine: Place,
	name: str(),
	why: PausedWhy,
	/** Who it ran as. */
	as: str(),
	/** What its last runs said. */
	notes: arr(str()),
});

/** A routine that paused itself. */
export type Stop = Static<typeof Stop>;

const StopAnswer = oneOf("again", "off");

export type StopAnswer = Static<typeof StopAnswer>;

/** Asks the Editors what becomes of a routine that paused itself. `again` turns it on, as whoever says so when the one it ran as is gone. */
export const Paused = routinesPlugin.request("paused", {
	version: 1,
	input: Stop,
	answer: StopAnswer,
	answeredBy: { atLeast: editor },
	title: messages.message("pausedTitle"),
	describe: ({ name }) => name,
});

const Approving = obj({
	routine: Place,
	/** Of the routine. */
	name: str(),
	/** The step, as a question. */
	step: str(),
	/** What the step before it said, and where. */
	from: str(),
	said: str(),
	session: union([SessionId, nul()]),
	back: opt(str()),
});

/** What a run wants a yes for. */
export type Approving = Static<typeof Approving>;

const Approval = obj({ how: oneOf("on", "back", "stop"), comment: str({ max: 2000 }) });

export type Approval = Static<typeof Approval>;

/** Asks the Editors whether a run goes on. */
export const Approve = routinesPlugin.request("approve", {
	version: 1,
	input: Approving,
	answer: Approval,
	answeredBy: { atLeast: editor },
	title: messages.message("approveTitle"),
	describe: ({ name, step }) => `${name}: ${step}`,
	validateAnswer: ({ back }, { how }) => {
		if (how === "back" && back === undefined) {
			throw new Error("There is no step to send it back to.");
		}
	},
});

const Result = obj({
	routine: Place,
	name: str(),
	state: oneOf("done", "nothing", "failed", "stopped"),
	note: str(),
	report: str(),
	/** What was filled in for it, by label. */
	values: arr(obj({ label: str(), value: str() })),
	session: union([SessionId, nul()]),
	workedMs: int(),
	cost: num({ min: 0 }),
});

/** What came out of a run. */
export type Result = Static<typeof Result>;

/** Shows a result in the Inbox of the person the routine runs as, until they have seen it. */
export const Told = routinesPlugin.request("told", {
	version: 1,
	input: Result,
	answer: lit("seen"),
	answeredBy: { atLeast: viewer },
	title: messages.message("toldTitle"),
	describe: ({ name, state, note }) => `${state === "failed" ? "Failed: " : ""}${note === "" ? name : note}`,
});

const FromTemplate = { times: When, sessions: obj({ kind: lit("session"), is: oneOf("done", "failed", "asks") }) };

const TemplateRest = {
	format: lit("pi-routine/1"),
	name: Name,
	/** What it is good for, in a line. */
	about: str({ max: 300 }),
	check: opt(Checking),
	prompt: str({ max: PROMPT_MAX }),
	rounds: TASK.rounds,
	command: opt(Command),
	...Allowed,
	...Limits,
	needs: Used.needs,
	blanks: Used.blanks,
	tells: obj({ to: oneOf("nobody", "inbox"), when: News }),
	callable: bool(),
};

/** What a routine is made from, without what belongs to one person or place. Written to files, so `format` stays. */
export const Template = obj({
	...TemplateRest,
	steps: opt(StepsList),
	atOnce: Used.atOnce,
	apart: Used.apart,
	starts: arr(union([FromTemplate.times, FromTemplate.sessions, Watched]), { max: STARTS_MAX }),
});

/** A template as it was kept before it could have steps. Never changes: the store compares it. */
export const SecondTemplate = obj({
	...TemplateRest,
	starts: arr(union([FromTemplate.times, FromTemplate.sessions, Watched]), { max: STARTS_MAX }),
});

/** The same, before it could watch something. */
export const FirstTemplate = obj({
	...TemplateRest,
	starts: arr(union([FromTemplate.times, FromTemplate.sessions]), { max: STARTS_MAX }),
});

export type Template = Static<typeof Template>;

export const Kept = obj({
	id: str({ min: 1, max: 100 }),
	template: Template,
	/** Agents anywhere in this Pi may draft from it. */
	lent: bool(),
});

/** A template a person keeps. */
export type Kept = Static<typeof Kept>;

export const Listed = obj({
	routine: Place,
	name: str(),
	on: bool(),
	starts: str(),
	last: str(),
	draft: Draft,
});

/** A routine as an agent reads it. */
export type Listed = Static<typeof Listed>;

export const Offered = obj({
	id: str({ min: 1, max: 200 }),
	name: Name,
	about: str(),
	blanks: Used.blanks,
});

/** A template as an agent finds it. */
export type Offered = Static<typeof Offered>;

export const Callable = obj({ routine: Place, name: str(), asks: Used.blanks });

/** A routine agents may start now, with what it asks for each time. */
export type Callable = Static<typeof Callable>;

export const Elsewhere = obj({
	/** Without: the machine Pi runs on. */
	machine: opt(str({ min: 1, max: 200 })),
	folder: TypedPath,
});

/** Makes and changes routines from any page. */
export const Making = routinesPlugin.remote("making", {
	version: 8,
	params: {},
	hostAddress: () => Server(),
	admission: obj({ person: PersonId }),
	state: {
		/** The person's own templates, by name. */
		kept: arr(Kept),
		/** Those that other plugins bring. */
		brought: arr(Template),
	},
	methods: {
		/** Keeps a template, in place of the one that has its name. */
		keep: method(obj({ template: Template, lent: bool() })),
		lend: method(obj({ id: str({ max: 100 }), lent: bool() })),
		drop: method(obj({ id: str({ max: 100 }) })),
		save: method(DraftAnswer, Place),
		/** The next times a schedule comes round. */
		times: method(Times, arr(int())),
	},
});

/** Pi's one desk for routines: agents draft at it, and its view lists them all. */
export const Desk = routinesPlugin.thing("desk", {
	version: 8,
	state: {},
	methods: {
		times: method(Times, arr(int())),
		/** Makes what a person accepted; none when nobody did. */
		accepted: method(
			obj({ request: str<RequestId>() }),
			union([obj({ routine: Place, by: str(), how: str() }), nul()]),
		),
		routines: method(obj({}), arr(Listed)),
		callable: method(obj({}), arr(Callable)),
		templates: method(obj({}), arr(Offered)),
		template: method(obj({ id: str({ max: 200 }) }), Template),
		/** The folder as its machine spells it; the machine by name or id. */
		folder: method(Elsewhere, Location),
		/** Starts a run of a routine that agents may start; it ends with a message to the calling session. */
		run: method(obj({ routine: Place, values: Values })),
	},
	ticks: {
		read: { label: messages.message("tickRead"), gives: ["times"], atLeast: viewer },
		draft: {
			label: messages.message("tickDraft"),
			gives: ["read", "accepted", "routines", "callable", "templates", "template", "folder", "run"],
			atLeast: viewer,
			for: "agents",
		},
	},
	input: obj({}),
	seed: { name: "Routines", input: {} },
});

/** The page of all routines. */
export const RoutinesView = routinesPlugin.view("routines");

export const WAKE_DAYS = 7;

export const Wake = obj({
	at: int(),
	text: str({ min: 1, max: 2000 }),
	/** Minutes between two; 0 for once. */
	every: int({ min: 0, max: 1440 }),
	/** When a repeating one ends at the latest. */
	until: int(),
});

/** When a session is woken, and what it is told. */
export type Wake = Static<typeof Wake>;

/** A session's wake-up: a message it gets later. Gone once it came. */
export const WakeUp = routinesPlugin.thing("wake-up", {
	version: 1,
	make: { atLeast: editor },
	state: { wake: Wake },
	methods: {
		now: method(obj({})),
		later: method(obj({ minutes: int({ min: 1, max: 1440 }) })),
		end: method(obj({})),
		/** The server only: wakes the session when it is time; when to come back (0: gone). */
		step: method(obj({}), int()),
	},
	ticks: {
		read: { label: messages.message("tickRead"), gives: ["wake"], atLeast: viewer },
		change: { label: messages.message("tickEdit"), gives: ["read", "now", "later", "end"], atLeast: participant },
		serve: { label: messages.message("tickWork"), gives: ["read", "step"], atLeast: admin, for: "people" },
	},
	input: Wake,
});
