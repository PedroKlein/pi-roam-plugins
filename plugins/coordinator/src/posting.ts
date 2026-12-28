// Waits until people here have read a message to another coordinator, has the server send it, and notes that in the
// chat. The note starts no run: there is nothing to do until the answer comes.
import type { Context, RequestId } from "@earendil-works/pi-roam/v1";
import {
	chord,
	defineTask,
	RequestSettled,
	raiseAsAgents,
	withRequestInvocation,
} from "@earendil-works/pi-roam/v1/worker";
import { type Delivered, type Letter, Post, Posted, SendLetter } from "../contract.ts";
import { coordinatorPlugin } from "../plugin.ts";
import { postedText } from "./words.ts";

interface Asking {
	readonly letter: Letter;
	readonly callId: string;
}

type State = { phase: "ask" } | { phase: "settled"; request: RequestId };

const DONE = { status: "terminal", outcome: { status: "completed", result: null } } as const;

export const Posting = defineTask<Asking, State, null>({
	name: coordinatorPlugin.id("posting"),
	version: 1,
	initial: () => ({ phase: "ask" }),
	phases: {
		ask: async (task, runtime, context) => {
			const { letter, callId } = task.input;
			const { taskId, conversationId } = runtime;

			const { request } = await raiseAsAgents(
				SendLetter,
				{ input: letter, why: "" },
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
			const { letter } = task.input;
			const delivered = await deliver(task.state.checkpoint.request, letter, context);
			const { state, to, why } = delivered;
			const text = postedText(delivered);
			const conversation = await runtime.conversation(runtime.conversationId, context);

			await runtime.commit(async (tx) => {
				await conversation?.admit(tx, {
					type: "write",
					entry: {
						kind: Posted.kind,
						data: { state, to, answer: letter.answers !== "", why },
						model: [{ role: "user", content: [{ type: "text", text }], timestamp: runtime.now() }],
					},
				});

				return DONE;
			}, context);
		},
	},
	abort: async (_task, runtime, context) =>
		runtime.commit(() => ({ status: "terminal", outcome: { status: "aborted" } }), context),
});

async function deliver(request: RequestId, letter: Letter, context: Context): Promise<Delivered> {
	try {
		return await chord(async (ctx) => {
			const { principal } = ctx;

			if (principal?.kind !== "worker") {
				throw new Error("Only a session's worker sends.");
			}

			return (await ctx.get(Post, { session: principal.session })).deliver({ request, letter }, ctx);
		}, context);
	} catch (error) {
		context.abortSignal?.throwIfAborted();

		return {
			state: "failed",
			to: letter.toName,
			by: "",
			text: letter.text,
			why: error instanceof Error ? error.message : String(error),
		};
	}
}
