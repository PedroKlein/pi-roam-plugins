// What is left of a coordinator's chat once it is too long. Roam's own summary is made for coding work; here it is what
// people want, what was decided and what is open, with the real list of threads below.
import { type Context, contribute, type FacetHost, type PiRoamPrincipal } from "@earendil-works/pi-roam/v1";
import {
	CompactionTask,
	chord,
	GenerationTask,
	type HookApi,
	hook,
	type Message,
	recordUsage,
} from "@earendil-works/pi-roam/v1/worker";
import {
	getThingWith,
	type HarnessPart,
	HarnessSettings,
	type OpenHarness,
	type RunSettings,
	SessionHarness,
	type SessionObjects,
} from "@earendil-works/pi-roam/v1/worker/harness";
import { Desk, type DeskId } from "../contract.ts";
import { coordinatorPlugin } from "../plugin.ts";
import { isMain } from "./section.ts";
import { summaryRequest, threadsText } from "./words.ts";

/** Where summarizing starts on a model that could hold more: long before the end, as every request costs what it holds. */
const START_AT = 400_000;
const ROAM_RESERVE = 16_384;
const ROAM_BACKGROUND = 32_768;

const RESULT_MAX = 2000;

/** Gives a coordinator's hooks: its own summary, and an earlier start of it. */
export function ownSummary(
	host: FacetHost<PiRoamPrincipal>,
): (desk: DeskId, objects: SessionObjects) => NonNullable<HarnessPart["hooks"]> {
	let start: (settings: RunSettings) => void = () => undefined;
	let harness: () => OpenHarness | undefined = () => undefined;

	contribute(host, coordinatorPlugin.id("summary"), (part) => {
		const settings = part.writable<RunSettings>({});
		const session = part.registry(SessionHarness);
		part.contribute(HarnessSettings, settings);

		start = (next) => {
			settings.set(next);
		};

		harness = () => session.value;
	});

	return (desk: DeskId, objects: SessionObjects) => [
		hook(CompactionTask, {
			beforeCompact: async ({ messages, instructions }, api, context) => {
				if (!isMain(objects, api.conversationId)) {
					return undefined;
				}

				const { model: ref, thinkingLevel } = await api.agent(context);
				const model = ref && api.models.getModel(ref.provider, ref.modelId);

				if (model === undefined) {
					return undefined;
				}

				const { system, text } = summaryRequest(chatOf(messages), instructions);

				const answer = await api.models.completeSimple(
					model,
					{
						messages: [
							{ role: "system", content: system, timestamp: api.now() },
							{ role: "user", content: [{ type: "text", text }], timestamp: api.now() },
						],
					},
					{
						cacheRetention: "none",
						signal: context.abortSignal,
						...(thinkingLevel === "off" ? {} : { reasoning: thinkingLevel }),
					},
				);

				await harness()?.durable.commit(
					async (tx) =>
						recordUsage(tx, api.conversationId, "models", `${answer.provider}/${answer.model}`, answer.usage),
					context,
				);

				const summary = textOf(answer.content).trim();

				// Roam then makes its own, and tries again where that helps.
				if (answer.stopReason !== "stop" || summary === "") {
					return undefined;
				}

				const threads = await chord(
					async (ctx) => (await getThingWith(Desk, desk, "coordinate", ctx)).look({}, ctx),
					context,
				);

				return { kind: "summary", summary: `${summary}\n\n${threadsText(threads)}` };
			},
		}),
		hook(GenerationTask, {
			beforeRequest: async (_request, api, context) => {
				if (isMain(objects, api.conversationId)) {
					start(await earlier(api, context));
				}

				return undefined;
			},
		}),
	];
}

/** Settings that start the summary near `START_AT` on the agent's model, unless people chose their own for the chat. */
async function earlier(api: HookApi, context: Context): Promise<RunSettings> {
	const { model: ref, compaction } = await api.agent(context);
	const window = (ref && api.models.getModel(ref.provider, ref.modelId))?.contextWindow ?? 0;
	const backgroundTokens = window - ROAM_RESERVE - START_AT;

	return ref === undefined || compaction !== undefined || backgroundTokens <= ROAM_BACKGROUND
		? {}
		: { compaction: { modelOverrides: { [`${ref.provider}/${ref.modelId}`]: { backgroundTokens } } } };
}

/** The chat as text, so a model reads it instead of going on with it. */
function chatOf(messages: readonly Message[]): string {
	return messages
		.flatMap((message): string[] => {
			const text = textOf(message.content);

			if (message.role === "user") {
				return [
					text.startsWith(EARLIER) ? `[Earlier summary]\n${withoutThreads(text)}` : `[Message to you]\n${text}`,
				];
			}

			if (message.role === "toolResult") {
				return text === "" ? [] : [`[It gave]\n${short(text)}`];
			}

			if (message.role === "assistant") {
				const calls = message.content.flatMap((part) =>
					part.type === "toolCall" ? [`[You called ${part.name}]\n${short(JSON.stringify(part.arguments))}`] : [],
				);

				return [...(text === "" ? [] : [`[You]\n${text}`]), ...calls];
			}

			return [];
		})
		.join("\n\n");
}

const EARLIER = "The conversation history before this point was compacted into";

const withoutThreads = (summary: string): string => summary.replace(/<threads-then>[\s\S]*<\/threads-then>/, "");

const short = (text: string): string => (text.length > RESULT_MAX ? `${text.slice(0, RESULT_MAX)}…` : text);

const textOf = (content: Message["content"]): string =>
	typeof content === "string"
		? content
		: content.flatMap((part) => (part.type === "text" ? [part.text] : [])).join("\n");
