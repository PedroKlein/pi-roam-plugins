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
	str,
	ThingsList,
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
	Checking,
	Desk,
	type Draft,
	Happening,
	LEAST,
	Level,
	LIMITS,
	Listed,
	Routine,
	Rules,
	WAKE_DAYS,
	WakeUp,
	When,
} from "../contract.ts";
import { AskDraft, theDesk } from "./drafting.ts";
import { whenWords } from "./when-words.ts";

const MINUTE = 60_000;

const LATER = agentTool(WakeUp.name, "later");

export const DESK_DESCRIPTION =
	"Routines: work that starts by itself, on a schedule or when something happens, in a session of its own.";

export const DESK_INSTRUCTIONS =
	`Draft a routine with ${agentTool(Desk.name, "draft")} when a person wants something done again and again, or later ` +
	"without this session. They get a card right here in the chat to change and turn on: say in one line that it is there, without repeating what it says or sending them to another page. Never wait for it, you are told. Ask for the least it " +
	"needs: `read` when it only looks, `commands` only when it has to run some, then with `bans` for what it must never " +
	"run, and say why in `needs`. When a command can tell that there is nothing to do, give it as `check`, so that such " +
	"a start costs nothing; try it yourself first if you may run commands. Write the prompt for an agent that knows nothing of this chat. To change a routine, " +
	`take its draft from ${agentTool(Desk.name, "list")}, edit it and draft it again with its \`routine\`. ` +
	`To look at something again in this same session, use ${LATER} instead.`;

const PROMPT =
	"What each run is told, whole: what to do, where, what counts as done, and what to do when there is nothing to do.";

const CHECK =
	"A shell command run before each start, where the run would work, within a minute. Nothing printed: no run, and no " +
	"cost. What it prints is told to the run. Ended by an error message: a failed run. `changed`: only when it prints " +
	"something else than for the last run that went well. It must change nothing.";

export function deskTools({ here }: SessionObjects): readonly CodeModeTool[] {
	return [
		defineTool({
			name: "draft",
			description:
				"Shows a person a routine to change and turn on. Nothing runs before they do. Answers its next times.",
			parameters: obj({
				routine: opt(described(WorkspaceId, "The routine to change. Omit for a new one.")),
				name: described(str({ min: 1, max: 100 }), "What it is for, in a few words."),
				when: opt(described(When, "When it starts. Omit when only a person or `on` starts it.")),
				zone: opt(described(str({ min: 1, max: 60 }), "The schedule's time zone. Omit for this machine's.")),
				on: opt(
					described(
						Happening,
						"Starts when this happens in sessions here, or to another routine here, instead of `when`.",
					),
				),
				check: opt(described(Checking, CHECK)),
				prompt: described(str({ min: 1, max: 20_000 }), PROMPT),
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
				needs: described(str({ max: 500 }), "Why it needs what it may use, in a line for the person."),
				minutes: opt(
					described(int({ min: 1, max: 1440 }), `The longest a run may work. ${String(LIMITS.minutes)} without.`),
				),
				dollars: opt(
					described(num({ min: 0.01, max: 1000 }), `The most a run may cost. ${String(LIMITS.dollars)} without.`),
				),
			}),
			structuredOutputSchema: obj({ next: arr(str()) }),
			execute: async ({ routine, when, zone, ...asked }, api, context) => {
				if (when !== undefined && asked.on !== undefined) {
					throw invalid("args", "Give `when` or `on`, not both.");
				}

				const local = zone ?? Intl.DateTimeFormat().resolvedOptions().timeZone;

				const { place, next } = await chord(async (ctx) => {
					const times = when === undefined ? [] : await (await theDesk(ctx)).times({ when, zone: local }, ctx);

					if (when !== undefined && times.length === 0) {
						throw invalid("args", `${whenWords(when)} has passed.`);
					}

					return { place: await placeOf(routine ?? here.info.value.workspace, ctx), next: times };
				}, context);

				const draft: Draft = {
					place,
					...(routine === undefined ? {} : { routine }),
					...(when === undefined ? {} : { when }),
					zone: local,
					rounds: 1,
					...LEAST,
					...asked,
					name: asked.name,
					prompt: asked.prompt,
					needs: asked.needs,
				};

				await api.commit(
					async (tx) =>
						tx.createTask(
							AskDraft,
							{ draft, callId: api.callId },
							{ ownership: { kind: "conversation" }, conversationId: api.conversationId, background: true },
						),
					context,
				);

				return answered({ next: next.map((at) => new Date(at).toISOString()) });
			},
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
