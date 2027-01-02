// The session's models, answering what a test Pi asks: each answer is a request in a task of its own, so nothing of
// it is ever in the chat, and its cost counts in the session's usage.
import { setTimeout as pause } from "node:timers/promises";
import {
	type Ctx,
	type FacetHost,
	invalid,
	type PiRoamPrincipal,
	type Static,
	until,
	uuidv7,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import { type ConversationKey, conversationId, conversationKey } from "@earendil-works/pi-roam/v1/harness";
import type { ModelId, ProviderId } from "@earendil-works/pi-roam/v1/providers";
import { admitBySessionAccess, defineTask, type Message, recordUsage } from "@earendil-works/pi-roam/v1/worker";
import { type OpenHarness, SessionHarness, SessionSettings } from "@earendil-works/pi-roam/v1/worker/harness";
import { type AskedModel, ModelAnswers } from "../contract.ts";
import { workbenchPlugin } from "../plugin.ts";

type Asked = Static<typeof AskedModel>;

type Input =
	| { readonly kind: "own" }
	| { readonly kind: "load"; readonly models: readonly Asked[]; readonly waits: boolean }
	| { readonly kind: "answer"; readonly model: Asked; readonly ask: string };

interface Result {
	readonly own?: Asked;
	readonly missing?: readonly Asked[];
	readonly error?: string;
}

type Said = Extract<Message, { role: "assistant" }>;

const ANSWER_MS = 180_000;
const LOAD_MS = 20_000;
const LOOK_MS = 100;

/** Requests and answers on their way: too large, and worth nothing later, to keep in a task. */
const requests = new Map<string, unknown>();
const answers = new Map<string, Said>();

export const AskModel = defineTask<Input, { phase: "ask" }, Result>({
	name: workbenchPlugin.id("ask-model"),
	version: 1,
	initial: () => ({ phase: "ask" }),
	phases: {
		ask: async ({ input }, runtime, context) => {
			if (input.kind === "own") {
				const { model } = await runtime.agent(context);

				return runtime.commit(
					() =>
						completed(
							model === undefined
								? {}
								: { own: { provider: model.provider as ProviderId, model: model.modelId as ModelId } },
						),
					context,
				);
			}

			if (input.kind === "load") {
				const end = runtime.now() + LOAD_MS;

				const missing = () =>
					input.models.filter(({ provider, model }) => runtime.models.getModel(provider, model) === undefined);

				while (input.waits && missing().length > 0 && runtime.now() < end) {
					await pause(LOOK_MS, undefined, { signal: runtime.signal });
				}

				return runtime.commit(() => completed({ missing: missing() }), context);
			}

			const model = runtime.models.getModel(input.model.provider, input.model.model);
			const request = requests.get(input.ask);

			if (model === undefined || request === undefined) {
				return runtime.commit(() => completed({ error: `The model ${input.model.model} is gone.` }), context);
			}

			const signal = AbortSignal.any([runtime.signal, AbortSignal.timeout(ANSWER_MS)]);

			const said = await runtime.models.completeSimple(
				model,
				request as Parameters<typeof runtime.models.completeSimple>[1],
				{ signal },
			);

			runtime.signal.throwIfAborted();
			answers.set(input.ask, said);

			return runtime.commit(async (tx) => {
				await recordUsage(tx, runtime.conversationId, "models", `${model.provider}/${model.id}`, said.usage);

				return completed({});
			}, context);
		},
	},
	abort: async (_task, runtime, context) =>
		runtime.commit(() => ({ status: "terminal", outcome: { status: "aborted" } }), context),
});

function completed(result: Result) {
	return { status: "terminal", outcome: { status: "completed", result } } as const;
}

export function serveModels(host: FacetHost<PiRoamPrincipal>): void {
	host.serve(
		ModelAnswers,
		(_params, _principal, _admitted, self) => {
			const harness = self.registry(SessionHarness);
			const settings = self.registry(SessionSettings);

			const ask = async (input: Input, ctx: Ctx<PiRoamPrincipal>): Promise<Result> => {
				const open = await until(harness, (now) => now !== undefined, ctx);
				await open?.ready(ctx);
				const known = await until(settings, (now) => now?.known === true, ctx);
				const main = known?.known === true ? conversationId(known.main) : undefined;
				const chat = main === undefined ? undefined : await open?.durable.conversation(main, ctx);

				if (open === undefined || chat === undefined) {
					throw invalid("args", "The session is closed.");
				}

				const { task, holders } = await chat.commit(async (tx) => {
					const asked = await tx.createTask(AskModel, input, {
						ownership: { kind: "conversation" },
						conversationId: chat.id,
						background: true,
					});

					const wanted = input.kind === "load" && input.waits ? input.models : [];

					const made = await Promise.all(
						wanted.map(async (model) => {
							const { id } = await tx.createConversation({ ownership: { kind: "task", taskId: asked } });

							return { model, conversation: conversationKey(id) };
						}),
					);

					return { task: asked, holders: made };
				}, ctx);

				const ended = open.durable.waitForTask(task, ctx);
				await hold(open, holders, ended, ctx);
				const { outcome } = (await ended).state;

				if (outcome.status !== "completed") {
					throw invalid("args", "It was stopped.");
				}

				if (outcome.result.error !== undefined) {
					throw invalid("args", outcome.result.error);
				}

				return outcome.result;
			};

			return {
				own: async (_args, ctx) => (await ask({ kind: "own" }, ctx)).own ?? null,
				load: async ({ models }, ctx) => {
					const { missing: absent = [] } = await ask({ kind: "load", models, waits: false }, ctx);

					if (absent.length === 0) {
						return null;
					}

					const { missing = [] } = await ask({ kind: "load", models: absent, waits: true }, ctx);

					if (missing.length > 0) {
						throw invalid("args", `Not ready to answer: ${missing.map(({ model }) => model).join(", ")}.`);
					}

					return null;
				},
				answer: async ({ model, request }, ctx) => {
					const id = uuidv7();
					requests.set(id, request);

					try {
						await ask({ kind: "answer", model, ask: id }, ctx);

						return answers.get(id);
					} finally {
						requests.delete(id);
						answers.delete(id);
					}
				},
			};
		},
		{ admit: admitBySessionAccess(ModelAnswers) },
	);
}

/**
 * Roam gives a session's worker only the models that the chat and its subagents use. So each other one is held by a
 * subagent that is told nothing, and archived once its model is there.
 */
async function hold(
	{ objects }: OpenHarness,
	holders: readonly { readonly model: Asked; readonly conversation: ConversationKey }[],
	loaded: Promise<unknown>,
	ctx: Ctx<PiRoamPrincipal>,
): Promise<void> {
	const spawning = objects === undefined ? undefined : withTicks(objects.agent, "spawn");
	const archiving = objects === undefined ? undefined : withTicks(objects.agent, "archive");

	for (const { model, conversation } of holders) {
		const name = `${model.model} for Workbench`;
		await spawning?.addAgent({ conversation, name, model: { ...model, thinking: "off" } }, ctx);
	}

	await loaded;

	for (const { conversation } of holders) {
		await archiving?.archiveAgent({ conversation, archived: true }, ctx);
	}
}
