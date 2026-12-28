// An agent's draft of a routine: a card a person changes and turns on, and the task that waits for them, makes the
// routine and tells the agent. The agent never waits.
import {
	type Ctx,
	idOf,
	invalid,
	type PiRoamPrincipal,
	type RequestId,
	ThingsList,
	until,
	type WithTicks,
} from "@earendil-works/pi-roam/v1";
import {
	chord,
	defineTask,
	RequestSettled,
	raiseAsAgents,
	withRequestInvocation,
} from "@earendil-works/pi-roam/v1/worker";
import { getThingWith } from "@earendil-works/pi-roam/v1/worker/harness";
import { Desk, type Draft, NewRoutine } from "../contract.ts";
import { routinesPlugin } from "../plugin.ts";

interface Asking {
	readonly draft: Draft;
	readonly callId: string;
}

type State = { phase: "ask" } | { phase: "settled"; request: RequestId };

const DONE = { status: "terminal", outcome: { status: "completed", result: null } } as const;

export const AskDraft = defineTask<Asking, State, null>({
	name: routinesPlugin.id("ask-draft"),
	version: 1,
	initial: () => ({ phase: "ask" }),
	phases: {
		ask: async (task, runtime, context) => {
			const { draft, callId } = task.input;
			const { taskId, conversationId } = runtime;

			const { request } = await raiseAsAgents(
				NewRoutine,
				{ input: draft, why: "" },
				withRequestInvocation({ taskId, conversationId, callId }, context),
			);

			await runtime.commit(
				() => ({
					status: "sleeping",
					signals: [RequestSettled.key(request)],
					checkpoint: { phase: "settled", request },
				}),
				context,
			);
		},
		settled: async (task, runtime, context) => {
			const { request } = task.state.checkpoint;
			const signal = await runtime.readSignal(RequestSettled, request, context);
			const resolved = signal?.kind === "value" && signal.value.status === "resolved";
			const content = resolved ? await madeOf(request, task.input.draft, context) : NOT_NOW(task.input.draft);
			const conversation = await runtime.conversation(runtime.conversationId, context);

			await runtime.commit(async (tx) => {
				await conversation?.admit(tx, { type: "input", whenBusy: "steer", onAbort: "keep", content });

				return DONE;
			}, context);
		},
	},
	abort: async (_task, runtime, context) =>
		runtime.commit(() => ({ status: "terminal", outcome: { status: "aborted" } }), context),
});

const NOT_NOW = ({ name }: Draft): string => `The routine "${name}" was not turned on. Don't draft it again unasked.`;

/** Has the server make what was accepted, and says what became of it. */
async function madeOf(request: RequestId, { name }: Draft, context: Parameters<typeof chord>[1]): Promise<string> {
	try {
		return await chord(async (ctx) => {
			const made = await (await theDesk(ctx)).accepted({ request }, ctx);

			if (made === null) {
				return `Nobody turned on the routine "${name}".`;
			}

			const how = made.how === "once" ? "has it run once now; it is off otherwise" : "turned it on";

			return `${made.by} ${how}. The routine's id is ${made.routine}. They may have changed your draft.`;
		}, context);
	} catch (error) {
		context.abortSignal?.throwIfAborted();

		return `The routine "${name}" couldn't be made: ${error instanceof Error ? error.message : String(error)}`;
	}
}

/** Pi's desk, as the session's agents hold it. */
export async function theDesk(ctx: Ctx<PiRoamPrincipal>): Promise<WithTicks<typeof Desk.contract, ["draft"]>> {
	const { principal } = ctx;

	if (principal?.kind !== "worker") {
		throw invalid("args", "Only a session's agents use the desk.");
	}

	const { list } = await ctx.get(ThingsList, { workspace: principal.session, kind: Desk.name, from: "" });
	const row = (await until(list, () => true, ctx)).rows.at(-1);
	const desk = row === undefined ? undefined : idOf(Desk, row);

	if (desk === undefined) {
		throw invalid("args", "Routines isn't ready yet. Try again in a moment.");
	}

	return getThingWith(Desk, desk, "draft", ctx);
}
