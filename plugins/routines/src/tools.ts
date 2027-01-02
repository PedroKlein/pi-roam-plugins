// The agents' tools: on routines, for a run on its own routine, and on their session's wake-ups.
import {
	agentTool,
	arr,
	bool,
	type Ctx,
	described,
	epochNow,
	idOf,
	int,
	invalid,
	nul,
	num,
	obj,
	oneOf,
	opt,
	type PiRoamPrincipal,
	sessionOf,
	str,
	ThingsList,
	union,
	until,
	Workspace,
	WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { chord } from "@earendil-works/pi-roam/v1/worker";
import {
	answered,
	type CodeModeTool,
	defineTool,
	getThingWith,
	makeAsAgents,
	type SessionObjects,
} from "@earendil-works/pi-roam/v1/worker/harness";
import {
	Blank,
	Checking,
	Desk,
	type Draft,
	Elsewhere,
	Level,
	LIMITS,
	Listed,
	Offered,
	REPORT_MAX,
	Routine,
	Rules,
	Starting,
	type Step,
	StepsList,
	type Tells,
	Values,
	WAKE_DAYS,
	WakeUp,
} from "../contract.ts";
import { clashes } from "./at-once.ts";
import { blankDraft } from "./blank-draft.ts";
import { blanksProblem } from "./blanks.ts";
import { backTo } from "./doing.ts";
import { AskDraft, theDesk } from "./drafting.ts";
import { isTime } from "./start-kinds.ts";
import { draftFrom, withValues } from "./templates.ts";
import { stepsProblem } from "./walk.ts";
import { whenWords } from "./when-words.ts";

const MINUTE = 60_000;

const LATER = agentTool(WakeUp.name, "later");

/** The two calls that lead to a new routine, whole, since models take what they aren't shown for missing. */
export const NEW_ROUTINE =
	`\`await tools.${agentTool(Desk.name, "templates")}({})\`, then ` +
	`\`await tools.${agentTool(Desk.name, "draft")}({ template: "<id>", values: [{ key: "<key>", value: "<value>" }] })\` ` +
	"from the one that fits, or with a `name`, `prompt` and `starts` of your own";

export const DESK_DESCRIPTION =
	'Routines: work that starts by itself, on a schedule or when something happens, in a session of its own. For "every ' +
	`Monday…", "for every new issue on GitHub…", "whenever…" or "tell me when…", in a codemode script: ${NEW_ROUTINE}. Write no script or cron job for that.`;

export const DESK_INSTRUCTIONS =
	`Draft a routine with ${agentTool(Desk.name, "draft")} when a person wants something done again and again, or later ` +
	`without this session. When ${agentTool(Desk.name, "templates")} has one for it, start from that. ` +
	"They get a card right here in the chat to change and turn on: say in one line that it is there, without repeating what it says or sending them to another page. Never wait for it, you are told. Ask for the least it " +
	"needs: `read` when it only looks, `commands` only when it has to run some, then with `bans` for what it must never " +
	"run, and say why in `needs`. When a command can tell that there is nothing to do, give it as `check`, so that such " +
	"a start costs nothing; try it yourself first if you may run commands. Write the prompt for an agent that knows nothing of this chat. To change a routine, " +
	"draft it with its `routine` and only what changes. " +
	"What differs from use to use, such as a repository, is a blank the person fills in on the card: never ask for it, " +
	"and give what you know as its value. Work that a script does whole is a `command`, which costs nothing. A template " +
	`file has the fields of a draft. When a person asks for something a routine here may do, look in that list, not in files: start a \`callable\` one with ${agentTool(Desk.name, "run")}. ` +
	`To look at something again in this same session, use ${LATER} instead.`;

const PROMPT =
	"What each run is told, whole: what to do, where, what counts as done, and what to do when there is nothing to do.";

const COMMAND =
	"Instead of `prompt`, for work that needs no model: a shell command each run is, as the person who turns it on, for " +
	"at most `minutes`. What it prints is the result, its last line the note, so end one that prints nothing with an " +
	"`echo` of what it did. An error code: a failed run. It has each blank as `$key`, so quote them, and what started it as `$ROUTINE_TEXT`.";

// Agents that look a tool up in code mode see only the first 120 characters.
const STEPS =
	"Instead of `prompt`: up to 12 steps in a row. `back`: the earlier step to redo; approvals need it. For code: `apart`. " +
	"For work that needs more than one hand or a person's yes. Each agent has a session of its own and is told what the " +
	"steps before it said, so give each its whole task and no more, and the least `level` it needs. A `command` step is " +
	"for what a script can tell, such as the tests; it has what the step before said as `$step_text`. An `approval`, its " +
	"name a question, waits in the Inbox for a yes. A step that doesn't find it good goes `back` up to `times`. A usual " +
	"order: plan (read), approval, build (commands), a test command with `back` to build, review (read) with `back` to " +
	"build. Steps share a folder, so use `apart` when they change code.";

const BLANKS =
	"What a person fills in: `{{key}}` in the prompt, `$key` in `check` and `command`. `value`: empty when you don't " +
	"know it. `choices`: none for any text. `ask`: said at each run that a person or an agent starts, instead of once.";

const SHOWN =
	"The card is in this chat and waits for a person. You are told what they do with it; until then the routine is in no " +
	"list. Don't draft it again.";

const STARTED =
	"It runs now, and how it ends comes to you as a message. Don't look for it in the list: do what else there is to do, " +
	"then end your turn.";

const CHECK =
	"A shell command run before each start, where the run would work, within a minute. Nothing printed: no run, and no " +
	"cost. What it prints is told to the run. Ended by an error message: a failed run. `changed`: only when it prints " +
	"something else than for the last run that went well. It must change nothing. `null` takes it away.";

export function deskTools({ here }: SessionObjects): readonly CodeModeTool[] {
	return [
		defineTool({
			name: "draft",
			description:
				"Shows a person a routine to change and turn on. Nothing runs before they do. Answers its next times.",
			parameters: obj({
				routine: opt(
					described(WorkspaceId, "The routine to change, from the list: give only what changes, the rest stays."),
				),
				template: opt(
					described(
						str({ max: 200 }),
						"The id of a template to start from, from the list of templates. What you give beside it replaces its own.",
					),
				),
				values: opt(described(Values, "What you know for the blanks of `template`. The person fills in the rest.")),
				name: opt(described(str({ min: 1, max: 100 }), "What a new one is for, in a few words.")),
				starts: opt(
					described(
						arr(Starting, { max: 10 }),
						"Each starts it by itself: a time, what happens in sessions here (`session`) or to another routine here (`routine`), something new on GitHub (`github`, asked for every minute with the person's own `gh`; `repo` as owner/name, empty for that of this folder), or each new line that a command prints (`lines`, for anything else a command can list). What is there already starts nothing. Omit when only a person or an agent starts it.",
					),
				),
				zone: opt(described(str({ min: 1, max: 60 }), "The time zone of its times. Omit for this machine's.")),
				check: opt(described(union([Checking, nul()]), CHECK)),
				prompt: opt(described(str({ min: 1, max: 20_000 }), PROMPT)),
				command: opt(described(str({ min: 1, max: 4000 }), COMMAND)),
				steps: opt(described(StepsList, STEPS)),
				blanks: opt(described(arr(Blank, { max: 20 }), BLANKS)),
				tells: opt(
					described(
						obj({ to: oneOf("nobody", "inbox", "here"), when: oneOf("news", "always", "failed") }),
						"Who gets each result: the person's Inbox, or this session, whose agent goes on with it. `news`: not when there was nothing to do. The Inbox and `news` without; `nobody` when its page is enough.",
					),
				),
				callable: opt(described(bool(), "Whether agents of this place may start it, as you would use a tool.")),
				rounds: opt(
					described(
						int({ min: 1, max: 50 }),
						"For work that goes on until it is done: how often a run that stops early is told to go on.",
					),
				),
				level: opt(
					described(
						Level,
						"read: only reads files, the default. edit: also writes them. commands: also runs commands.",
					),
				),
				tools: opt(
					described(arr(str()), "Other tools it needs, by full name; a trailing * stands for all that start so."),
				),
				bans: opt(described(arr(str()), "Commands it must never run, by how they start, such as `git push`.")),
				memory: opt(
					described(bool(), "Whether its runs keep a note for the next ones, such as what they last saw."),
				),
				atOnce: opt(
					described(
						int({ min: 1, max: 10 }),
						"How many runs may go on at the same time; 1 without. Above 1, runs that change files need `apart`.",
					),
				),
				apart: opt(
					described(
						bool(),
						"Each run gets a git worktree of its own, on a new branch, so that nothing it does touches the folder people work in. For runs that change code.",
					),
				),
				at: opt(
					described(
						Elsewhere,
						"The folder its runs work in, when it isn't the one of this place, as a full path. `machine`: another machine Pi knows, by name.",
					),
				),
				needs: opt(described(str({ max: 500 }), "Why it needs what it may use, in a line for the person.")),
				minutes: opt(
					described(int({ min: 1, max: 1440 }), `The longest a run may work. ${String(LIMITS.minutes)} without.`),
				),
				dollars: opt(
					described(num({ min: 0.01, max: 1000 }), `The most a run may cost. ${String(LIMITS.dollars)} without.`),
				),
			}),
			structuredOutputSchema: obj({ next: arr(str()), shown: str() }),
			execute: async ({ routine, template, values = [], check, tells, at, ...asked }, api, context) => {
				const { draft, next } = await chord(async (ctx) => {
					const desk = await theDesk(ctx);
					const { check: known, ...base } = await baseOf({ routine, template }, here.info.value.workspace, ctx);
					const checked = check === undefined ? known : check;

					const whole: Draft = {
						...(WORK.some((key) => asked[key] !== undefined) ? withoutWork(base) : base),
						...asked,
						...(asked.steps === undefined ? {} : { steps: withWayBack(asked.steps) }),
						...(checked === undefined || checked === null ? {} : { check: checked }),
						...(at === undefined ? {} : { at: await desk.folder(at, ctx) }),
						blanks: filledWith(asked.blanks ?? base.blanks, values),
						tells: tells === undefined ? base.tells : { when: tells.when, to: whom(tells.to, here) },
					};

					const problem = draftProblem(whole);

					if (problem !== undefined) {
						throw invalid("args", problem);
					}

					const { starts, zone: local } = whole;
					const all: number[] = [];

					for (const when of starts) {
						if (isTime(when)) {
							const times = await desk.times({ when, zone: local }, ctx);

							if (times.length === 0) {
								throw invalid("args", `${whenWords(when)} has passed.`);
							}

							all.push(...times);
						}
					}

					return {
						draft: whole,
						next: all.sort((one, other) => one - other).slice(0, 3),
					};
				}, context);

				await api.commit(
					async (tx) =>
						tx.createTask(
							AskDraft,
							{ draft, callId: api.callId },
							{ ownership: { kind: "conversation" }, conversationId: api.conversationId, background: true },
						),
					context,
				);

				return answered({ next: next.map((each) => new Date(each).toISOString()), shown: SHOWN });
			},
		}),
		defineTool({
			name: "run",
			description:
				"Starts a run of a `callable` routine of this place, in a session of its own. It does real work at once: only when a person asked for what this routine does, never to see how one works. Never wait for it: how it ended comes here as a message.",
			parameters: obj({
				routine: described(WorkspaceId, "Its id, from the list."),
				values: opt(described(Values, "For each of its blanks with `ask`.")),
			}),
			structuredOutputSchema: str(),
			execute: async ({ routine, values = [] }, _api, context) => {
				await chord(async (ctx) => (await theDesk(ctx)).run({ routine, values }, ctx), context);

				return answered(STARTED);
			},
		}),
		defineTool({
			name: "templates",
			description:
				"Routines ready to use, for what a person asks often. Look here before you write one yourself, then draft with its id as `template`.",
			parameters: obj({}),
			structuredOutputSchema: arr(Offered),
			replay: "safe",
			execute: async (_args, _api, context) =>
				answered(await chord(async (ctx) => (await theDesk(ctx)).templates({}, ctx), context)),
		}),
		defineTool({
			name: "list",
			description: "The routines of this place: whether each is on, how its last run went, and its draft to change.",
			parameters: obj({}),
			structuredOutputSchema: arr(Listed),
			replay: "safe",
			execute: async (_args, _api, context) =>
				answered(await chord(async (ctx) => (await theDesk(ctx)).routines({}, ctx), context)),
		}),
	];
}

/** What a draft starts from: the routine it changes, a template, or nothing yet. */
async function baseOf(
	{ routine, template }: { readonly routine: WorkspaceId | undefined; readonly template: string | undefined },
	session: WorkspaceId,
	ctx: Ctx<PiRoamPrincipal>,
): Promise<Draft> {
	const desk = await theDesk(ctx);

	if (routine !== undefined) {
		const known = (await desk.routines({}, ctx)).find((each) => each.routine === routine);

		if (known === undefined) {
			throw invalid("args", "There is no such routine here. The list of routines has their ids.");
		}

		return known.draft;
	}

	const place = await placeOf(session, ctx);

	return template === undefined ? blankDraft(place) : draftFrom(await desk.template({ id: template }, ctx), place);
}

const WORK = ["prompt", "command", "steps"] as const;

/** `draft` without what it does, for a draft that says that itself. */
function withoutWork(draft: Draft): Draft {
	const { command: _command, steps: _steps, ...rest } = draft;

	return { ...rest, prompt: "" };
}

/** `steps` with a step to go back to for each approval that names none, so that a person can do more than stop there. */
const withWayBack = (steps: readonly Step[]): Step[] =>
	steps.map((step) => {
		const back = step.kind === "approval" ? (step.back ?? backTo(steps, step).at(-1)) : undefined;

		return back === undefined ? step : { ...step, back };
	});

const whom = (to: "here" | "inbox" | "nobody", here: SessionObjects["here"]): Tells["to"] =>
	to === "here" ? { kind: "session", session: sessionOf(here.info.value.workspace) } : { kind: to };

function filledWith(blanks: readonly Blank[], values: Values): Blank[] {
	try {
		return withValues(blanks, values);
	} catch (error) {
		throw invalid("args", error instanceof Error ? error.message : String(error));
	}
}

function draftProblem(draft: Draft): string | undefined {
	const { name, prompt, command, steps, blanks } = draft;

	if (name.trim() === "") {
		return "Give it a `name`.";
	}

	if ([prompt !== "", command !== undefined, steps !== undefined].filter((given) => given).length !== 1) {
		return "Give `prompt`, `command` or `steps`, one of them.";
	}

	const wrong = steps === undefined ? undefined : stepsProblem(steps);

	if (wrong !== undefined) {
		return wrong;
	}

	return clashes(draft)
		? "Several runs that change files at the same time need their own copy of the code: `apart`."
		: blanksProblem(blanks);
}

/** The place `inside` is in, past the routine a run is in. */
async function placeOf(inside: WorkspaceId, ctx: Ctx<PiRoamPrincipal>): Promise<WorkspaceId> {
	const { parent } = (await ctx.get(Workspace, { workspace: inside })).info.value;

	if (parent === null) {
		throw invalid("args", "This session is in no place a routine could live in.");
	}

	const above = (await ctx.get(Workspace, { workspace: parent })).info.value;

	return above.kind === Routine.name ? placeOf(parent, ctx) : parent;
}

export const RULES_DESCRIPTION = "The routine this session is a run of.";

export function rulesTools({ here }: SessionObjects): readonly CodeModeTool[] {
	const own = async (ctx: Ctx<PiRoamPrincipal>) => {
		const { list } = await ctx.get(ThingsList, { workspace: here.info.value.workspace, kind: Rules.name, from: "" });
		const row = (await until(list, () => true, ctx)).rows.at(-1);
		const rules = row === undefined ? undefined : idOf(Rules, row);

		if (rules === undefined) {
			throw invalid("args", "This session is no run of a routine.");
		}

		return getThingWith(Rules, rules, "own", ctx);
	};

	return [
		defineTool({
			name: "finish",
			description:
				"Says how this run ended, once, at its end. `nothing`: there was nothing to do. `failed`: it couldn't be done.",
			parameters: obj({
				result: oneOf("done", "nothing", "failed"),
				note: described(str({ min: 1, max: 300 }), "What came out, in one line for a list of runs."),
				report: opt(
					described(
						str({ max: REPORT_MAX }),
						"What a person who wasn't here should read, in Markdown, when the note doesn't say it all.",
					),
				),
			}),
			structuredOutputSchema: nul(),
			execute: async (ending, _api, context) =>
				answered(await chord(async (ctx) => (await own(ctx)).finish(ending, ctx), context)),
		}),
		defineTool({
			name: "remember",
			description: "Replaces the note the next runs of this routine start with.",
			parameters: obj({ notes: str({ max: 4000 }) }),
			structuredOutputSchema: nul(),
			execute: async ({ notes }, _api, context) =>
				answered(await chord(async (ctx) => (await own(ctx)).remember({ notes }, ctx), context)),
		}),
	];
}

export const WAKE_DESCRIPTION = "Wake-ups: this session gets a message later and goes on by itself.";

export const WAKE_INSTRUCTIONS =
	`When a person says to check something later, or you wait for something outside, set a wake-up with ${LATER} and end ` +
	"your turn. Never sleep in a command for it. The person sees it under the message box and can stop it.";

export function wakeTools({ here }: SessionObjects): readonly CodeModeTool[] {
	return [
		defineTool({
			name: "later",
			description:
				"Wakes this session in `minutes` with `text`, once, or again every `minutes` for `hours`. Stop a repeating one " +
				"yourself once there is nothing left to look at.",
			parameters: obj({
				minutes: int({ min: 1, max: WAKE_DAYS * 1440 }),
				text: described(str({ min: 1, max: 2000 }), "What to do then, for you."),
				hours: opt(described(num({ min: 0.1, max: WAKE_DAYS * 24 }), "Repeat, for at most this long.")),
			}),
			structuredOutputSchema: obj({ wake: str(), at: str() }),
			execute: async ({ minutes, text, hours }, _api, context) => {
				const at = epochNow() + minutes * MINUTE;
				const every = hours === undefined ? 0 : minutes;

				if (every > 1440) {
					throw invalid("args", "Repeat at least daily, or draft a routine.");
				}

				const ends = hours === undefined ? 0 : epochNow() + hours * 60 * MINUTE;
				const input = { at, text, every, until: ends };

				const wake = await chord(
					async (ctx) => makeAsAgents(here, undefined, WakeUp, { name: "Wake-up", input }, ctx),
					context,
				);

				return answered({ wake, at: new Date(at).toISOString() });
			},
		}),
		defineTool({
			name: "stop",
			description: "Takes back this session's wake-ups.",
			parameters: obj({}),
			structuredOutputSchema: obj({ stopped: int() }),
			execute: async (_args, _api, context) =>
				answered(
					await chord(async (ctx) => {
						const session = here.info.value.workspace;
						const { list } = await ctx.get(ThingsList, { workspace: session, kind: WakeUp.name, from: "here" });
						const wakes = (await until(list, () => true, ctx)).rows.flatMap((row) => idOf(WakeUp, row) ?? []);

						for (const wake of wakes) {
							await (await getThingWith(WakeUp, wake, "change", ctx)).end({}, ctx);
						}

						return { stopped: wakes.length };
					}, context),
				),
		}),
	];
}
