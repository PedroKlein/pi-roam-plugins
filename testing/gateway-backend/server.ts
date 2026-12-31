import {
	constant,
	defineFacet,
	type IdOf,
	invalid,
	type JsonValue,
	method,
	obj,
	str,
	unknown,
} from "@earendil-works/pi-roam/v1";
import {
	DEFAULT_PROMPT_CACHE,
	ModelId,
	type ModelsRefreshedAt,
	PromptCache,
	type ProviderTypeId,
} from "@earendil-works/pi-roam/v1/providers";
import { thingServer } from "@earendil-works/pi-roam/v1/server";
import {
	ModelDefinitions,
	ModelRows,
	modelInfo,
	modelRows,
	setPromptCache,
} from "@earendil-works/pi-roam/v1/server/providers";
import { Backend, BackendKind, backendPlugin } from "./contract.ts";

const BackendValue = backendPlugin.thingValue(BackendKind, "endpoint", {
	version: 1,
	schema: Backend,
	empty: { baseUrl: "", key: "", models: [] },
});

const PromptCacheValue = backendPlugin.thingValue(BackendKind, "prompt-cache", {
	version: 1,
	schema: PromptCache,
	empty: DEFAULT_PROMPT_CACHE,
});

function definitionOf(id: ModelId, baseUrl: string) {
	return {
		id,
		name: `Model ${id}`,
		api: "openai-completions",
		provider: "test-backend",
		baseUrl,
		reasoning: false,
		input: ["text" as const],
		cost: { input: 3, output: 15, cacheRead: 0, cacheWrite: 0 },
		contextWindow: id.startsWith("million") ? 1_000_000 : 128_000,
		maxTokens: 16_384,
	};
}

const Definitions = backendPlugin.local("definitions", {
	version: 1,
	params: { thing: str<IdOf<typeof BackendKind>>() },
	members: { rows: ModelRows, definition: method(obj({ model: ModelId }), unknown()) },
});

export default defineFacet((host, self) => {
	host.serve(Definitions, ({ thing }, object) => {
		const backend = BackendValue.at(object, thing);

		const infos = object.derive([backend.value], ([{ models, baseUrl }]) =>
			models.map((id) => modelInfo(definitionOf(id, baseUrl))),
		);

		return {
			rows: modelRows(object, infos),
			definition: async ({ model }) => {
				const { models, baseUrl } = backend.value.value;

				return Promise.resolve(models.includes(model) ? definitionOf(model, baseUrl) : null);
			},
		};
	});

	thingServer(host, BackendKind, {
		values: [BackendValue, PromptCacheValue],
		implement: ({ thing, self: object }) => {
			const backend = BackendValue.at(object, thing);
			const promptCache = PromptCacheValue.at(object, thing);

			return {
				info: constant({
					providerType: "test-backend" as ProviderTypeId,
					providerName: "Test backend",
					method: "api_key" as const,
					status: "signedIn" as const,
					catalog: { kind: "listed" as const },
				}),
				models: object.list("models", object.get(Definitions, { thing }).rows).value,
				modelsRefreshedAt: constant<ModelsRefreshedAt>({ kind: "none" }),
				authorize: async () => Promise.resolve({ auth: { apiKey: backend.value.value.key } }),
				signInAgain: async () => Promise.reject(invalid("args", "test-backend: nothing to sign in to")),
				refreshModels: async () => Promise.reject(invalid("args", "test-backend: nothing to refresh")),
				promptCache: promptCache.value,
				setPromptCache: async (change, ctx) => setPromptCache(promptCache, change, ctx),
			};
		},
		making: async ({ thing, input }, ctx) => {
			await BackendValue.start(thing, input, ctx);
		},
	});

	self.contribute(ModelDefinitions, [
		{
			kind: BackendKind.name,
			definition: async (thing, model, ctx) =>
				((await (
					await ctx.get(Definitions, { thing: thing as string as IdOf<typeof BackendKind> })
				).definition({ model }, ctx)) ?? undefined) as JsonValue | undefined,
		},
	]);
});
