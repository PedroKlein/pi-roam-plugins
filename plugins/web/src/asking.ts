// Asks a person about a page or a search an agent can't do alone, and brings the answer back to that agent. The request
// is raised in a waiting task's name, so the agent goes on meanwhile and a restart loses nothing.
import type { Context, RequestId } from "@earendil-works/pi-roam/v1";
import {
	defineTask,
	RequestSettled,
	type RequestSettledValue,
	raiseAsAgents,
	withRequestInvocation,
} from "@earendil-works/pi-roam/v1/worker";
import type { CodeModeTool } from "@earendil-works/pi-roam/v1/worker/harness";
import {
	type PageAnswer,
	type PageInput,
	PageRequest,
	type SettledData,
	SettledEntry,
	type StoppedAnswer,
	type StoppedInput,
	StoppedRequest,
} from "../contract.ts";
import { webPlugin } from "../plugin.ts";

type Question =
	| { readonly kind: "page"; readonly input: PageInput }
	| { readonly kind: "stopped"; readonly input: StoppedInput };

type Asked = Question & { readonly callId: string };

type State = { phase: "raise"; attempt: number } | { phase: "answered"; request: RequestId };

type ToolApi = Pick<Parameters<CodeModeTool["execute"]>[1], "callId" | "commit" | "conversationId">;

const ATTEMPTS = 5;
const RETRY_MS = 2000;
const DONE = { status: "terminal", outcome: { status: "completed", result: null } } as const;

/** The questions open now: a script that searches five times asks once. */
const open = new Set<string>();

const keyOf = (asked: Question): string => (asked.kind === "page" ? asked.input.url : asked.input.web);

/** Asks, unless the same is asked already. */
export async function ask(question: Question, api: ToolApi, context: Context): Promise<void> {
	if (open.has(keyOf(question))) {
		return;
	}

	open.add(keyOf(question));
	const { callId, conversationId } = api;

	try {
		await api.commit(
			async (tx) =>
				tx.createTask(
					Asking,
					{ ...question, callId },
					{ ownership: { kind: "conversation" }, conversationId, background: true },
				),
			context,
		);
	} catch (error) {
		open.delete(keyOf(question));
		throw error;
	}
}

export const Asking = defineTask<Asked, State, null>({
	name: webPlugin.id("asking"),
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
					open.delete(keyOf(task.input));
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
			const settled = signal?.kind === "value" ? settledOf(task.input, signal.value) : undefined;
			const conversation = await runtime.conversation(runtime.conversationId, context);

			await runtime.commit(async (tx) => {
				if (settled !== undefined) {
					await conversation?.admit(tx, {
						type: "input",
						whenBusy: "steer",
						onAbort: "keep",
						content: wordsOf(settled),
						entry: { kind: SettledEntry.kind, data: settled },
					});
				}

				return DONE;
			}, context);

			open.delete(keyOf(task.input));
		},
	},
	abort: async (task, runtime, context) => {
		open.delete(keyOf(task.input));

		return runtime.commit(() => ({ status: "terminal", outcome: { status: "aborted" } }), context);
	},
});

async function raise(
	asked: Asked,
	{ taskId, conversationId }: Pick<Parameters<typeof withRequestInvocation>[0], "taskId" | "conversationId">,
	context: Context,
): ReturnType<typeof raiseAsAgents> {
	const invocation = withRequestInvocation({ taskId, conversationId, callId: asked.callId }, context);

	return asked.kind === "page"
		? raiseAsAgents(PageRequest, { input: asked.input, why: "" }, invocation)
		: raiseAsAgents(StoppedRequest, { input: asked.input, why: "" }, invocation);
}

/** How it ended, for the agent; nothing for one that was withdrawn. */
function settledOf(asked: Asked, { status, result }: RequestSettledValue): SettledData | undefined {
	if (status === "closed") {
		return undefined;
	}

	// The server checked it against the request type's answer.
	const choice = status === "resolved" ? (result as PageAnswer | StoppedAnswer).choice : "without";

	return { choice, ...(asked.kind === "page" ? { url: asked.input.url } : {}) };
}

function wordsOf({ choice, url }: SettledData): string {
	switch (choice) {
		case "browser":
			return (
				`The person opened ${url ?? "the page"} in your browser and has control of it. Read it there with the Browser ` +
				"tools: a call waits until they hand it back."
			);
		case "again":
			return "Web search works again. Search again for what you still need.";
		case "without":
			return url === undefined
				? "The person wants you to go on without searching the web. Say what you couldn't check."
				: `The person wants you to go on without ${url}. Say what you couldn't check.`;
	}
}
