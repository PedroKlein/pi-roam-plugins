// Brings a person's note back to the agent that asked for them. The request is raised in this task's name, so Pi Roam
// wakes the task, not the asking call, when it settles: a restart loses nothing, however long the person takes.
import type { Context, RequestId, SessionId } from "@earendil-works/pi-roam/v1";
import {
	chord,
	defineTask,
	RequestSettled,
	type RequestSettledValue,
	raiseAsAgents,
	withRequestInvocation,
} from "@earendil-works/pi-roam/v1/worker";
import {
	BrowserView,
	type HandedBack,
	HandedBackEntry,
	HandOff,
	type HandOffInput,
	type HandOffResult,
} from "../contract.ts";
import { browserPlugin } from "../plugin.ts";

export interface Asked {
	readonly input: HandOffInput;
	readonly session: SessionId;
	readonly callId: string;
}

type State = { phase: "raise"; attempt: number } | { phase: "answered"; request: RequestId };

const RAISE_ATTEMPTS = 5;
const RETRY_MS = 2000;
const DONE = { status: "terminal", outcome: { status: "completed", result: null } } as const;

/** Raises `asked` in the name of a waiting task. Again for the same task, it answers the same request. */
export async function raise(
	{ input, callId }: Asked,
	task: Pick<Parameters<typeof withRequestInvocation>[0], "taskId" | "conversationId">,
	context: Context,
): ReturnType<typeof raiseAsAgents> {
	const { taskId, conversationId } = task;

	return raiseAsAgents(
		HandOff,
		{ input, why: "" },
		withRequestInvocation({ taskId, conversationId, callId }, context),
	);
}

export const Waiting = defineTask<Asked, State, null>({
	name: browserPlugin.id("waiting"),
	version: 1,
	initial: () => ({ phase: "raise", attempt: 1 }),
	phases: {
		raise: async (task, runtime, context) => {
			let request: RequestId;

			try {
				({ request } = await raise(task.input, runtime, context));
				await tellAsked(task.input, request, context);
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
			const ended = signal?.kind === "value" ? endOf(signal.value) : undefined;
			const conversation = await runtime.conversation(runtime.conversationId, context);
			await tellAsked(task.input, null, context);

			await runtime.commit(async (tx) => {
				if (ended !== undefined) {
					await conversation?.admit(tx, {
						type: "input",
						whenBusy: "steer",
						onAbort: "keep",
						content: wordsOf(ended),
						entry: { kind: HandedBackEntry.kind, data: ended },
					});
				}

				return DONE;
			}, context);
		},
	},
	abort: async (_task, runtime, context) =>
		runtime.commit(() => ({ status: "terminal", outcome: { status: "aborted" } }), context),
});

/** Tells the Browser pane which request handing back answers, if any. */
async function tellAsked({ session, input }: Asked, request: RequestId | null, context: Context): Promise<void> {
	const { conversation } = input;
	await chord(async (ctx) => (await ctx.get(BrowserView, { session, conversation })).asks({ request }, ctx), context);
}

/** How the request ended, for the agent; nothing for one that was withdrawn. */
function endOf({ status, result }: RequestSettledValue): HandedBack | undefined {
	switch (status) {
		case "closed":
			return undefined;
		case "resolved": {
			// The server checked it against the request type's result.
			const { note, declined } = result as HandOffResult;

			return { status: declined === true ? "declined" : status, note };
		}

		case "declined":
		case "expired":
			return { status, note: "" };
	}
}

function wordsOf({ status, note }: HandedBack): string {
	switch (status) {
		case "resolved":
			return (
				"The person handed the browser back. The page may have changed: snapshot it before you go on." +
				(note === "" ? "" : `\n\nTheir note: ${note}`)
			);
		case "declined":
			return "The person can't do it in the browser now. Go on without it, or say what you need.";
		case "expired":
			return "Nobody took over the browser in time.";
	}
}
