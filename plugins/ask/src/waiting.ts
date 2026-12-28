// Brings a form's answers back to the agent that asked. The request is raised in this task's name, so Pi Roam wakes the
// task, not the asking call, when it settles: the agent goes on meanwhile, and a restart loses nothing.
import type { Context, PersonId, RequestId } from "@earendil-works/pi-roam/v1";
import {
	chord,
	defineTask,
	RequestSettled,
	type RequestSettledValue,
	raiseAsAgents,
	withRequestInvocation,
} from "@earendil-works/pi-roam/v1/worker";
import {
	type Answerer,
	AnswersEntry,
	type AskAnswer,
	type AskInput,
	Questions,
	type Settled,
	WhoAnswered,
} from "../contract.ts";
import { askPlugin } from "../plugin.ts";
import { questionsTitle, settledRows, settledText } from "./answers.ts";
import { votedRows, voteOf } from "./votes.ts";

export interface Asked {
	readonly input: AskInput;
	readonly why: string;
	readonly to?: PersonId[];
	readonly callId: string;
}

type State = { phase: "raise"; attempt: number } | { phase: "answered"; request: RequestId; attempt?: number };

const ATTEMPTS = 5;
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

				if (attempt >= ATTEMPTS) {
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
			const { request, attempt = 1 } = task.state.checkpoint;
			const signal = await runtime.readSignal(RequestSettled, request, context);
			let who: readonly Answerer[] = [];

			try {
				who = await whoAnswered(request, context);
			} catch (error) {
				runtime.signal.throwIfAborted();

				if (attempt < ATTEMPTS) {
					await runtime.sleepUntil(
						runtime.now() + RETRY_MS,
						{ phase: "answered", request, attempt: attempt + 1 },
						context,
					);

					return;
				}

				if (voteOf(task.input.input) !== undefined) {
					throw error;
				}
			}

			const settled = signal?.kind === "value" ? settledOf(task.input.input, signal.value, who) : undefined;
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

async function whoAnswered(request: RequestId, context: Context): Promise<readonly Answerer[]> {
	return chord(async (ctx) => {
		const { principal } = ctx;

		return principal?.kind === "worker"
			? (await ctx.get(WhoAnswered, { session: principal.session })).who({ request }, ctx)
			: [];
	}, context);
}

/** How the form ended, for the agent; nothing for one that was withdrawn. */
function settledOf(
	input: AskInput,
	{ status, result }: RequestSettledValue,
	who: readonly Answerer[],
): Settled | undefined {
	const [one] = who;
	const by = one === undefined ? {} : { by: { person: one.person, name: one.name } };

	switch (status) {
		case "closed":
			return undefined;
		case "resolved": {
			if (voteOf(input) !== undefined) {
				const voters = who.flatMap(({ name, answer }) => (answer === null ? [] : [{ name, answer }]));

				return voters.length === 0 ? { status: "declined", rows: [] } : { status, rows: votedRows(input, voters) };
			}

			// The server checked it against the request type's answer.
			return { status, rows: settledRows(input, result as AskAnswer), ...by };
		}

		case "declined":
			return { status, rows: [], ...by };
		case "expired":
			return { status, rows: [] };
	}
}
