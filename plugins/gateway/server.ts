// The gateway on the server: its configuration, which of its providers rest (one state for every session), and each
// request's next route, authorized by the provider itself as the session's agents.
import {
	arr,
	type Ctx,
	constant,
	defineFacet,
	invalid,
	type JsonValue,
	type KindName,
	type PiRoamPrincipal,
	PluginError,
} from "@earendil-works/pi-roam/v1";
import {
	CompatibleKind,
	DEFAULT_PROMPT_CACHE,
	ModelProvider,
	PromptCache,
	type ProviderId,
	type ProviderTypeId,
} from "@earendil-works/pi-roam/v1/providers";
import { ServerRuntime, Things, thingAs, thingServer } from "@earendil-works/pi-roam/v1/server";
import { ModelDefinitions, setPromptCache } from "@earendil-works/pi-roam/v1/server/providers";
import { type Failure, GATEWAY_ENV, type GatewayId, GatewayKind, type NextRoute, Rest } from "./contract.ts";
import { messages } from "./messages.ts";
import { gatewayPlugin } from "./plugin.ts";
import { GatewayModels, SetupValue, serveGatewayModels } from "./src/offered.ts";
import { changeSetup, FileValue, keepIn, readAgain } from "./src/settings-file.ts";
import {
	attempts,
	resetAt,
	resetsNamedIn,
	restingAt,
	withAlias,
	withModel,
	withoutAlias,
	withoutProvider,
	withProvider,
	withProviderFields,
} from "./src/setup.ts";
import { checkThisDevice } from "./src/this-device.ts";

/** How long a provider that is failing for now rests, unless its answer says. */
const TRANSIENT_REST_MS = 60_000;

/** The longest a provider's own "retry after" is believed. */
const RETRY_AFTER_MAX_MS = 3_600_000;

const RestingValue = gatewayPlugin.thingValue(GatewayKind, "resting", { version: 1, schema: arr(Rest), empty: [] });

const PromptCacheValue = gatewayPlugin.thingValue(GatewayKind, "prompt-cache", {
	version: 1,
	schema: PromptCache,
	empty: DEFAULT_PROMPT_CACHE,
});

export default defineFacet((host, self) => {
	serveGatewayModels(host);

	thingServer(host, GatewayKind, {
		policy: { restrict: {} },
		values: [SetupValue, RestingValue, PromptCacheValue, FileValue],
		implement: ({ thing, workspace, caller, self: object }) => {
			const setup = SetupValue.at(object, thing);
			const resting = RestingValue.at(object, thing);
			const promptCache = PromptCacheValue.at(object, thing);
			const offered = object.get(GatewayModels, { gateway: thing });
			const things = object.get(Things, {});
			const sources = object.registry(ModelDefinitions);
			const asProvider = thingAs(object, ModelProvider);
			const runtime = object.registry(ServerRuntime);
			const file = FileValue.at(object, thing);
			const fileNow = object.derive([file.value], ([{ path, missing, problem }]) => ({ path, missing, problem }));

			const held = {
				gateway: thing,
				setup,
				file,
				host: () => runtime.value.host,
				checkDevice: async (ctx: Ctx<PiRoamPrincipal>) => checkThisDevice(workspace, caller, ctx),
			};

			const untilOf = (provider: ProviderId, failure: Failure, now: number) => {
				if (failure.kind === "limit") {
					const resets = setup.value.value.providers.find((row) => row.provider === provider)?.resets;

					return resetAt(resetsNamedIn(failure.reason) ?? resets ?? "after-hour", now);
				}

				const wait = Math.min(failure.retryAfterMs ?? TRANSIENT_REST_MS, RETRY_AFTER_MAX_MS);

				return (now + wait) as Rest["until"];
			};

			const putToRest = async (
				provider: ProviderId,
				failure: Failure,
				cause: Rest["cause"],
				ctx: Parameters<typeof resting.update>[1],
			) => {
				if (!setup.value.value.providers.some((row) => row.provider === provider)) {
					return;
				}

				const now = Date.now();
				const until = untilOf(provider, failure, now);

				await resting.update((rests) => {
					const others = restingAt(rests, now).filter((rest) => rest.provider !== provider);
					const longer = rests.find((rest) => rest.provider === provider && rest.until > until);

					return [...others, longer ?? { provider, until, cause, reason: failure.reason }];
				}, ctx);
			};

			return {
				info: constant({
					providerType: "gateway" as ProviderTypeId,
					providerName: "Gateway",
					method: "api_key" as const,
					status: "signedIn" as const,
					catalog: { kind: "listed" as const },
				}),
				models: object.list("models", offered.rows).value,
				modelsRefreshedAt: object.derive([offered.refreshedAt], ([at]) => at),
				authorize: async () => Promise.resolve({ auth: {}, env: { [GATEWAY_ENV]: thing } }),
				signInAgain: async () =>
					Promise.reject(
						invalid("args", "gateway: nothing to sign in to", { message: messages.message("noSignIn") }),
					),
				refreshModels: async (_args, ctx) => {
					await readAgain(held, ctx);

					return offered.refresh({}, ctx);
				},
				promptCache: promptCache.value,
				setPromptCache: async (change, ctx) => setPromptCache(promptCache, change, ctx),
				setup: () => setup.value,
				resting: () => resting.value,
				file: () => fileNow,
				keepIn: async ({ path }, ctx) => keepIn(held, path.trim(), workspace, ctx),
				route: async ({ alias, tried }, ctx): Promise<NextRoute> => {
					const reasons: string[] = [];

					for (const { provider, model } of attempts(setup.value.value, resting.value.value, alias, Date.now())) {
						if (tried.includes(provider)) {
							continue;
						}

						try {
							const ref = await asProvider({ workspace, thing: provider }, ctx);

							if (ref.authorize === undefined) {
								throw new PluginError(gatewayPlugin.id("no-use"), "this session's agents may not use it");
							}

							const kind = await things.kindOf({ thing: provider }, ctx);

							const definition =
								kind === null
									? undefined
									: await sources.value.get(kind)?.value.definition(provider, model, ctx);

							if (kind === null || definition === undefined) {
								throw new PluginError(gatewayPlugin.id("no-model"), `it doesn't offer ${model} now`);
							}

							const auth = await ref.authorize({}, ctx);

							return { kind: "route", route: { provider, kind, definition, auth } };
						} catch (error) {
							ctx.abortSignal?.throwIfAborted();
							const name = await things.nameOf({ thing: provider }, ctx);
							reasons.push(`${name ?? provider}: ${reasonOf(error)}`);
						}
					}

					return { kind: "none", reasons };
				},
				report: async ({ provider, failure }, ctx) => {
					await putToRest(provider, failure, failure.kind, ctx);

					return null;
				},
				addAlias: async ({ alias }, ctx) => changeSetup(held, (now) => withAlias(now, alias), ctx),
				removeAlias: async ({ alias }, ctx) => changeSetup(held, (now) => withoutAlias(now, alias), ctx),
				setModel: async ({ alias, provider, model }, ctx) => {
					if (model !== null) {
						await checkBackend(provider, ctx);
					}

					return changeSetup(held, (now) => withModel(now, alias, provider, model), ctx);
				},
				addProvider: async ({ provider }, ctx) => {
					await checkBackend(provider, ctx);

					return changeSetup(held, (now) => withProvider(now, provider), ctx);
				},
				removeProvider: async ({ provider }, ctx) => {
					await changeSetup(held, (now) => withoutProvider(now, provider), ctx);

					return resting.update((rests) => rests.filter((rest) => rest.provider !== provider), ctx);
				},
				setProvider: async ({ provider, ...fields }, ctx) =>
					changeSetup(held, (now) => withProviderFields(now, provider, fields), ctx),
				pin: async ({ provider }, ctx) =>
					changeSetup(
						held,
						(now) => {
							if (provider !== null && !now.providers.some((row) => row.provider === provider)) {
								throw invalid("args", `gateway: ${provider} is not one of its providers`, {
									message: messages.message("notAProvider"),
								});
							}

							return { ...now, pinned: provider };
						},
						ctx,
					),
				rest: async ({ provider }, ctx) => {
					await putToRest(provider, { kind: "limit", reason: "Rested by hand" }, "hand", ctx);

					return null;
				},
				wake: async ({ provider }, ctx) =>
					resting.update((rests) => rests.filter((rest) => rest.provider !== provider), ctx),
			};

			/** Refuses a provider the caller isn't let in on, and one whose requests a plugin can't make. */
			async function checkBackend(provider: ProviderId, ctx: Parameters<typeof resting.update>[1]): Promise<void> {
				await asProvider({ workspace, thing: provider }, ctx);
				const kind = await things.kindOf({ thing: provider }, ctx);

				if (kind === null || UNROUTABLE.has(kind)) {
					throw invalid("args", `gateway: ${provider} (${kind ?? "gone"}) can't be behind a gateway`, {
						message: messages.message("unroutable"),
					});
				}
			}
		},
	});

	self.contribute(ModelDefinitions, [
		{
			kind: GatewayKind.name,
			definition: async (gateway, alias, ctx) => {
				const offered = await ctx.get(GatewayModels, { gateway: gateway as string as GatewayId });

				return ((await offered.definition({ alias }, ctx)) ?? undefined) as JsonValue | undefined;
			},
		},
	]);
});

/** Kinds no gateway can route to: another gateway, and compatible endpoints, whose auth Roam binds to its own worker. */
const UNROUTABLE: ReadonlySet<KindName> = new Set([GatewayKind.name, CompatibleKind.name]);

/** Why a provider gave no route, for the session's error. */
function reasonOf(error: unknown): string {
	if (error instanceof PluginError && error.code === "pi.providers.needs-model") {
		return "it has custom settings, which Roam lets only its own requests use";
	}

	return error instanceof Error ? error.message : String(error);
}
