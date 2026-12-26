// Brings a form's answers back to the agent that asked. The request is raised in this task's name, so Pi Roam wakes the
// task, not the asking call, when it settles: the agent goes on meanwhile, and a restart loses nothing.
import type { Context, PersonId, RequestId } from "@earendil-works/pi-roam/v1";
import {
	defineTask,
	RequestSettled,
	type RequestSettledValue,
	raiseAsAgents,
	withRequestInvocation,
} from "@earendil-works/pi-roam/v1/worker";
import { AnswersEntry, type AskAnswer, type AskInput, Questions, type Settled } from "../contract.ts";
import { askPlugin } from "../plugin.ts";
import { questionsTitle, settledRows, settledText } from "./answers.ts";

export interface Asked {
	readonly input: AskInput;
	readonly why: string;
	readonly to?: PersonId[];
	readonly callId: string;
}

type State = { phase: "raise"; attempt: number } | { phase: "answered"; request: RequestId };

const RAISE_ATTEMPTS = 5;
const RETRY_MS = 2000;
const DONE = { status: "terminal", outcome: { status: "completed", result: null } } as const;

/** Raises `asked` in the name of a waiting task. Again for the same task, it answers the same request. */
export async function raise(
	{ input, why, to, callId }: Asked,
	task: Pick<Parameters<typeof withRequestInvocation>[0], "taskId" | "conversationId">,
	context: Context,
): ReturnType<typeof raiseAsAgents> {
	const { taskId, conversationId } = task;

	return raiseAsAgents(
		Questions,
		{ input, why, ...(to === undefined ? {} : { to }) },
		withRequestInvocation({ taskId, conversationId, callId }, context),
	);
}

export const Waiting = defineTask<Asked, State, null>({
	name: askPlugin.id("waiting"),
	version: 1,
	initial: () => ({ phase: "raise", attempt: 1 }),
	phases: {
		raise: async (task, runtime, context) => {
			let request: RequestId;

			try {
				({ request } = await raise(task.input, runtime, context));
			} catch (error) {
				runtime.signal.throwIfAborted();
				const { attempt } = task.state.checkpoint;

				if (attempt >= RAISE_ATTEMPTS) {
					throw error;
				}

				await runtime.sleepUntil(runtime.now() + RETRY_MS, { phase: "raise", attempt: attempt + 1 }, context);

				return;
			}

			await runtime.commit(
				() => ({
					status: "sleeping",
					signals: [RequestSettled.key(request)],
					checkpoint: { phase: "answered", request },
				}),
				context,
			);
		},
		answered: async (task, runtime, context) => {
			const signal = await runtime.readSignal(RequestSettled, task.state.checkpoint.request, context);
			const settled = signal?.kind === "value" ? settledOf(task.input.input, signal.value) : undefined;
			const conversation = await runtime.conversation(runtime.conversationId, context);

			await runtime.commit(async (tx) => {
				if (settled !== undefined) {
					await conversation?.admit(tx, {
						type: "input",
						whenBusy: "steer",
						onAbort: "keep",
						content: settledText(settled, questionsTitle(task.input.input.questions)),
						entry: { kind: AnswersEntry.kind, data: settled },
					});
				}

				return DONE;
			}, context);
		},
	},
	abort: async (_task, runtime, context) =>
		runtime.commit(() => ({ status: "terminal", outcome: { status: "aborted" } }), context),
});

/** How the form ended, for the agent; nothing for one that was withdrawn. */
function settledOf(input: AskInput, { status, result }: RequestSettledValue): Settled | undefined {
	switch (status) {
		case "closed":
			return undefined;
		case "resolved":
			// The server checked it against the request type's answer.
			return { status, ...settledRows(input, result as AskAnswer) };
		case "declined":
		case "expired":
			return { status, rows: [] };
	}
}
