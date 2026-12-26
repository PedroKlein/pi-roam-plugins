// A gateway's request code on a session's worker: each request runs on the route the server gives, and moves to the
// next one when a provider fails before it answered anything. Its messages keep the real provider and model, so the
// conversation shows who answered, and pi-ai replays signatures and thinking to the provider that made them.
import type { Api, Context, Model, Provider } from "@earendil-works/pi-roam/v1";
import { BACKGROUND_CONTEXT, withAbortSignal } from "@earendil-works/pi-roam/v1";
import type { ModelId, ProviderId } from "@earendil-works/pi-roam/v1/providers";
import {
	type AssistantMessageEvent,
	type AssistantMessageEventStream,
	clampThinkingLevel,
	lazyStream,
	mergeHeaders,
	type SimpleStreamOptions,
	type StreamOptions,
} from "@earendil-works/pi-roam/v1/worker";
import { type Failure, GATEWAY_ENV, type NextRoute, type Route } from "../contract.ts";
import { type Answer, failureOf } from "./failure.ts";

/** What a request needs of the server: its next route, and telling it that a provider failed. */
export interface Router {
	route(args: { alias: ModelId; tried: ProviderId[] }, context: Context): Promise<NextRoute>;
	report(args: { provider: ProviderId; failure: Failure }, context: Context): Promise<unknown>;
}

/** What the request code reads of the worker: a gateway's router, and a provider kind's request code. */
export interface GatewaySource {
	readonly router: (gateway: string) => Router | undefined;
	readonly code: (kind: Route["kind"]) => Promise<Provider>;
}

/** The shortest key or header value taken out of an error. */
const SECRET_MIN = 6;

type Send<O extends StreamOptions> = (code: Provider, model: Model<Api>, options: O) => AssistantMessageEventStream;

/** The gateway kind's request code over `source`. */
export function gatewayProvider(source: GatewaySource): Provider {
	return {
		id: "gateway",
		name: "Gateway",
		auth: { apiKey: { name: "Gateway", resolve: async () => Promise.resolve(undefined) } },
		getModels: () => [],
		stream: (model, context, options) =>
			lazyStream(
				model,
				async () =>
					Promise.resolve(
						failover(source, model, options, (code, real, sent) => code.stream(real, context, sent)),
					),
				undefined,
				options?.signal,
			),
		streamSimple: (model, context, options) =>
			lazyStream(
				model,
				async () =>
					Promise.resolve(
						failover<SimpleStreamOptions>(source, model, options, (code, real, sent) => {
							const level = clampThinkingLevel(real, sent.reasoning ?? "off");

							return code.streamSimple(real, context, {
								...sent,
								reasoning: level === "off" ? undefined : level,
							});
						}),
					),
				undefined,
				options?.signal,
			),
	};
}

async function* failover<O extends StreamOptions>(
	source: GatewaySource,
	model: Model<Api>,
	options: O | undefined,
	send: Send<O>,
): AsyncGenerator<AssistantMessageEvent> {
	const { [GATEWAY_ENV]: gateway = "", ...env } = options?.env ?? {};
	const router = source.router(gateway);

	if (router === undefined) {
		throw new Error("This session no longer has the model gateway.");
	}

	const context =
		options?.signal === undefined ? BACKGROUND_CONTEXT : withAbortSignal(options.signal, BACKGROUND_CONTEXT);

	const alias = model.id as ModelId;
	const tried: ProviderId[] = [];
	let held: AssistantMessageEvent[] = [];

	for (;;) {
		const next = await router.route({ alias, tried }, context);

		if (next.kind === "none") {
			if (held.length === 0) {
				throw new Error(noRoute(alias, next.reasons));
			}

			// The last provider's own error: Roam's retry decides on its words.
			yield* held;

			return;
		}

		const { route } = next;
		tried.push(route.provider);
		held = [];
		let answer: Answer | undefined;
		let answered = false;
		const code = await source.code(route.kind);
		const definition = route.definition as Model<Api>;

		const events = send(
			code,
			{ ...definition, baseUrl: route.auth.auth.baseUrl ?? definition.baseUrl, provider: code.id },
			{
				...options,
				apiKey: route.auth.auth.apiKey,
				headers: mergeHeaders(route.auth.auth.headers, options?.headers),
				env: { ...route.auth.env, ...env },
				onResponse: async (response, real) => {
					answer = response;
					await options?.onResponse?.(response, real);
				},
			} as O,
		);

		let failed = false;

		for await (const event of events) {
			if (event.type !== "error") {
				if (answered || event.type === "start") {
					if (answered) {
						yield event;
					} else {
						held.push(event);
					}

					continue;
				}

				answered = true;
				yield* held;
				yield event;

				continue;
			}

			const clean = withoutSecrets(event, route.auth.auth);
			const failure = event.reason === "aborted" ? undefined : failureOf(clean.error, answer);

			if (failure !== undefined) {
				await router.report({ provider: route.provider, failure }, context);
			}

			if (answered || failure === undefined) {
				yield* answered ? [] : held;
				yield clean;

				return;
			}

			held.push(clean);
			failed = true;
		}

		if (!failed) {
			return;
		}
	}
}

/** Why no provider could take a request, for the conversation. */
function noRoute(alias: string, reasons: readonly string[]): string {
	return reasons.length === 0
		? `The gateway has no provider for ${alias}.`
		: `The gateway found no provider for ${alias}: ${reasons.join("; ")}`;
}

/** `event` with the request's key and header values taken out of its text: the conversation keeps it. */
function withoutSecrets(
	event: Extract<AssistantMessageEvent, { type: "error" }>,
	auth: Route["auth"]["auth"],
): Extract<AssistantMessageEvent, { type: "error" }> {
	const secrets = [auth.apiKey, ...Object.values(auth.headers ?? {})]
		.filter((value) => typeof value === "string")
		.filter((value) => value.length >= SECRET_MIN)
		.toSorted((a, b) => b.length - a.length);

	const text = event.error.errorMessage;

	if (text === undefined) {
		return event;
	}

	const errorMessage = secrets.reduce((clean, secret) => clean.replaceAll(secret, "[redacted]"), text);

	return { ...event, error: { ...event.error, errorMessage } };
}
