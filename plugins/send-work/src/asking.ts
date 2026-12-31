// One model request in a background task, so nothing of it is ever in the session's chat.
import { type Context, invalid, type PiRoamPrincipal, type Self, until } from "@earendil-works/pi-roam/v1";
import { conversationId } from "@earendil-works/pi-roam/v1/harness";
import { defineTask, recordUsage } from "@earendil-works/pi-roam/v1/worker";
import { SessionHarness, SessionSettings } from "@earendil-works/pi-roam/v1/worker/harness";
import { sendWorkPlugin } from "../plugin.ts";

interface Asked {
	readonly system: string;
	readonly text: string;
}

interface Answered {
	readonly answer: string;
	readonly error: string;
}

export const Ask = defineTask<Asked, { phase: "ask" }, Answered>({
	name: sendWorkPlugin.id("ask"),
	version: 1,
	initial: () => ({ phase: "ask" }),
	phases: {
		ask: async ({ input }, runtime, context) => {
			const { model: chosen } = await runtime.agent(context);
			const model = chosen === undefined ? undefined : runtime.models.getModel(chosen.provider, chosen.modelId);

			if (model === undefined) {
				return runtime.commit(
					() => completed({ answer: "", error: "No model is set up to find the place." }),
					context,
				);
			}

			const message = await runtime.models.completeSimple(
				model,
				{
					systemPrompt: input.system,
					messages: [{ role: "user", content: input.text, timestamp: runtime.now() }],
				},
				{ signal: runtime.signal, cacheRetention: "none" },
			);

			runtime.signal.throwIfAborted();
			const answer = message.content.flatMap((part) => (part.type === "text" ? [part.text] : [])).join("");
			const isFailed = message.stopReason === "error" || message.stopReason === "aborted" || answer === "";
			const error = isFailed ? (message.errorMessage ?? "The model said nothing.") : "";

			return runtime.commit(async (tx) => {
				await recordUsage(
					tx,
					runtime.conversationId,
					"models",
					`${message.provider}/${message.model}`,
					message.usage,
				);

				return completed({ answer, error });
			}, context);
		},
	},
	abort: async (_task, runtime, context) =>
		runtime.commit(() => ({ status: "terminal", outcome: { status: "aborted" } }), context),
});

function completed(result: Answered) {
	return { status: "terminal", outcome: { status: "completed", result } } as const;
}

/** Asks the model of the session that `self` is served in. */
export function askModel(self: Self<PiRoamPrincipal>): (asked: Asked, ctx: Context) => Promise<Answered> {
	const harness = self.registry(SessionHarness);
	const settings = self.registry(SessionSettings);

	return async (asked, ctx) => {
		const known = await until(settings, (now) => now?.known === true, ctx);
		const open = await until(harness, (now) => now !== undefined, ctx);
		await open?.ready(ctx);

		const conversation =
			known?.known === true ? await open?.durable.conversation(conversationId(known.main), ctx) : undefined;

		if (open === undefined || conversation === undefined) {
			throw invalid("args", "the session is closed");
		}

		const task = await conversation.commit(
			async (tx) =>
				tx.createTask(Ask, asked, {
					ownership: { kind: "conversation" },
					conversationId: conversation.id,
					background: true,
				}),
			ctx,
		);

		const { outcome } = (await open.durable.waitForTask(task, ctx)).state;

		return outcome.status === "completed" ? outcome.result : { answer: "", error: "The question was stopped." };
	};
}
