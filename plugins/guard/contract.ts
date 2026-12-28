// What the facets share: the Guard of a place with its rules, and the request that carries a paused command.
import {
	admin,
	arr,
	EpochMs,
	editor,
	int,
	type JsonValue,
	method,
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
import { messages } from "./messages.ts";
import { guardPlugin } from "./plugin.ts";
import { ACTIONS } from "./src/rules.ts";

const RuleId = str({ min: 1, max: 100 });

const RuleAction = oneOf(...ACTIONS);

const RuleName = str({ min: 1, max: 80 });

const Pattern = str({ min: 1, max: 400 });

const CustomRule = obj({ id: RuleId, name: RuleName, pattern: Pattern, action: RuleAction });

/** Who may allow a paused command: at least this role in its session. */
const Approvers = oneOf("participant", "editor");

export type Approvers = Static<typeof Approvers>;

export const GuardSettings = obj({
	/** The rules that come with Guard and do something else than they start with. */
	actions: arr(obj({ rule: RuleId, action: RuleAction })),
	custom: arr(CustomRule, { max: 100 }),
	approvers: opt(Approvers),
});

/** A place's rules. */
export type GuardSettings = Static<typeof GuardSettings>;

/** Whoever may not use the machine doesn't get to allow a risky command on it, unless a place says so. */
export const approversOf = ({ approvers = "editor" }: GuardSettings): Approvers => approvers;

/** A rule allowed in a session for a while; `until` is `NO_TIME` when it lasts until taken back. */
export const Pass = obj({
	session: SessionId,
	rule: RuleId,
	name: RuleName,
	by: str(),
	/** Who `by` is. None on a pass from before version 2. */
	person: opt(PersonId),
	until: EpochMs,
});

export type Pass = Static<typeof Pass>;

/** A question only Editors were asked, for the others in its session: Pi Roam shows them no more than that it is there. */
export const Wait = obj({ session: SessionId, request: str<RequestId>(), rules: arr(RuleName) });

export type Wait = Static<typeof Wait>;

/** How often a rule asked in a month (`2026-12`), and how often the answer was yes. */
export const Tally = obj({ rule: RuleId, month: str(), asked: int(), allowed: int() });

export type Tally = Static<typeof Tally>;

/** The Guard of a place and everything below it. A nearer one replaces it whole. */
export const GuardKind = guardPlugin.thing("guard", {
	version: 2,
	make: { atLeast: { people: editor, agents: admin } },
	placeAtLeast: { people: editor, agents: admin },
	override: true,
	state: { settings: GuardSettings, passes: arr(Pass), waits: arr(Wait), tallies: arr(Tally) },
	methods: {
		setAction: method(obj({ rule: RuleId, action: RuleAction })),
		setApprovers: method(obj({ approvers: Approvers })),
		addRule: method(obj({ name: RuleName, pattern: Pattern })),
		removeRule: method(obj({ rule: RuleId })),
		/** One's own passes; an Editor of the session, or of this Guard, takes back anyone's. */
		takeBack: method(obj({ session: SessionId, rules: arr(RuleId) })),
		/** Notes that `request` asks Editors about `rules`. */
		waiting: method(obj({ request: str<RequestId>(), rules: arr(RuleName) })),
		/** Notes how the request that asked about `rules` was answered, as the server recorded it. */
		settled: method(obj({ request: str<RequestId>(), rules: arr(obj({ rule: RuleId, name: RuleName })) })),
	},
	ticks: {
		read: { label: messages.message("tickRead"), gives: ["settings", "passes", "waits", "tallies"], atLeast: viewer },
		use: {
			label: messages.message("tickUse"),
			for: "agents",
			gives: ["read", "waiting", "settled"],
			atLeast: viewer,
		},
		own: {
			label: messages.message("tickTakeBack"),
			for: "people",
			gives: ["read", "takeBack"],
			atLeast: participant,
		},
		edit: {
			label: messages.message("tickEdit"),
			for: "people",
			gives: ["read", "setAction", "setApprovers", "addRule", "removeRule", "takeBack"],
			atLeast: editor,
		},
	},
	input: obj({ settings: opt(GuardSettings) }),
	seed: { name: "Guard", input: {} },
});

/** The longest command a person is asked about: a longer one can't be shown whole. */
export const COMMAND_MAX = 20_000;

const Input = obj({
	/** The command, or the path of the file. */
	command: str({ max: COMMAND_MAX }),
	kind: oneOf("command", "terminal", "read", "change"),
	/** What asked, `ranges` being where in `command`. */
	rules: arr(obj({ rule: RuleId, name: RuleName, ranges: arr(obj({ start: int(), end: int() })) }), { min: 1 }),
	folder: opt(str()),
	terminal: opt(str()),
	subagent: opt(str()),
	/** Whose message the agent is working on, and how it starts. */
	prompted: opt(obj({ person: PersonId, name: str(), text: str() })),
});

/** A paused command, as a person reads it. */
export type GuardInput = Static<typeof Input>;

const Answer = obj({
	decision: oneOf("once", "session", "deny"),
	/** When a `session` one ends. */
	until: opt(EpochMs),
	/** What to do instead of a denied one, for the agent. */
	note: opt(str({ max: 4000 })),
});

export type GuardAnswer = Static<typeof Answer>;

/** A list in words: `Force push and Git rewrite`. */
export const listed = (names: readonly string[]): string =>
	new Intl.ListFormat("en", { type: "conjunction" }).format(names);

const approval = {
	version: 2,
	input: Input,
	answer: Answer,
	raisedBy: "agents",
	workerRaise: true,
	// The paused call learns the answer itself, so no notice starts a turn of its own.
	notice: false,
	title: messages.message("title"),
	describe: ({ rules }: GuardInput) => listed(rules.map(({ name }) => name)),
	migrate: { input: (old: JsonValue) => old as GuardInput, answer: (old: JsonValue) => old as GuardAnswer },
} as const;

/** May this command run? The first answer settles it. One request type per role, as a type's role is fixed. */
export const Approvals = {
	participant: guardPlugin.request("approval", {
		...approval,
		answeredBy: { atLeast: participant },
		waiting: "Waiting for you",
	}),
	editor: guardPlugin.request("editor-approval", {
		...approval,
		answeredBy: { atLeast: editor },
		waiting: "Waiting for an Editor",
	}),
};
