// The gateway kind: a model provider whose models are aliases, each running on the first of the gateway's providers
// that has a model for it and isn't resting.
import {
	arr,
	bool,
	EpochMs,
	editor,
	type IdOf,
	int,
	KindName,
	lit,
	method,
	nul,
	obj,
	oneOf,
	opt,
	type Static,
	str,
	union,
	unknown,
	viewer,
} from "@earendil-works/pi-roam/v1";
import { ModelId, ModelProvider, ProviderId, RequestAuth } from "@earendil-works/pi-roam/v1/providers";
import { messages } from "./messages.ts";
import { gatewayPlugin } from "./plugin.ts";

export { messages } from "./messages.ts";

/** An alias: the model id sessions, subagents and defaults name. */
export const Alias = str<ModelId>({ pattern: "^[a-z0-9][a-z0-9.-]{0,63}$" });

/** When a provider's limit resets: an hour after it was hit, or at the next UTC hour, day or month. */
export const Resets = oneOf("after-hour", "utc-hour", "utc-day", "utc-month");
export type Resets = Static<typeof Resets>;

/** One provider of a gateway, in the order they are tried; a reserve one is used only while pinned. */
const ProviderSetup = obj({ provider: ProviderId, reserve: bool(), resets: Resets });

/** One alias and the model each provider runs it on. */
const AliasSetup = obj({ alias: Alias, models: arr(obj({ provider: ProviderId, model: ModelId })) });

/** A gateway's configuration. */
export const Setup = obj({
	providers: arr(ProviderSetup),
	aliases: arr(AliasSetup),
	pinned: union([ProviderId, nul()]),
});
export type Setup = Static<typeof Setup>;

/** A provider left alone until `until`: it hit a limit, it was failing, or a person rested it; `reason` in its own words. */
export const Rest = obj({
	provider: ProviderId,
	until: EpochMs,
	cause: oneOf("limit", "transient", "hand"),
	reason: str(),
});
export type Rest = Static<typeof Rest>;

/**
 * The file a gateway is kept in, on Pi's machine (`path` `""`: none), the providers it names that aren't here, and why it
 * can't be used now (`""`: it can).
 */
export const SettingsFile = obj({ path: str(), missing: arr(str()), problem: str() });
export type SettingsFile = Static<typeof SettingsFile>;

/** What a failed request says of its provider: it hit a limit, or it is failing for now. */
export const Failure = obj({ kind: oneOf("limit", "transient"), reason: str({ max: 500 }), retryAfterMs: opt(int()) });
export type Failure = Static<typeof Failure>;

/** Where one attempt of a request goes. */
export const Route = obj({
	provider: ProviderId,
	kind: KindName,
	definition: unknown(),
	auth: RequestAuth,
});
export type Route = Static<typeof Route>;

/** The next route of a request, or why no provider is left. */
export const NextRoute = union([
	obj({ kind: lit("route"), route: Route }),
	obj({ kind: lit("none"), reasons: arr(str()) }),
]);
export type NextRoute = Static<typeof NextRoute>;

const OfProvider = obj({ provider: ProviderId });

/**
 * A model gateway. Everyone let in sees its aliases, their providers and which rest; Configure changes them. `route`
 * and `report` are its worker code's: a request asks for its next route as the session's agents, who must hold Use on
 * the provider it goes to.
 */
export const GatewayKind = gatewayPlugin.thing("gateway", {
	implements: ModelProvider,
	version: 1,
	make: { atLeast: editor, for: "people" },
	state: { setup: Setup, resting: arr(Rest), file: SettingsFile },
	methods: {
		route: method(obj({ alias: Alias, tried: arr(ProviderId) }), NextRoute),
		report: method(obj({ provider: ProviderId, failure: Failure })),
		addAlias: method(obj({ alias: Alias })),
		removeAlias: method(obj({ alias: Alias })),
		/** Sets the model `provider` runs `alias` on (`null`: none), adding either when it is new. */
		setModel: method(obj({ alias: Alias, provider: ProviderId, model: union([ModelId, nul()]) })),
		addProvider: method(OfProvider),
		removeProvider: method(OfProvider),
		/** Changes the fields given; `position` is its place in the order, from 0. */
		setProvider: method(
			obj({ provider: ProviderId, reserve: opt(bool()), resets: opt(Resets), position: opt(int({ min: 0 })) }),
		),
		/** Tries `provider` before all others (`null`: back to the order). */
		pin: method(obj({ provider: union([ProviderId, nul()]) })),
		/** Leaves `provider` alone until its limit would reset. */
		rest: method(OfProvider),
		wake: method(OfProvider),
		/** Keeps the gateway in the file at `path`: what it holds, or a new one with the setup as it is (`""`: in no file). */
		keepIn: method(obj({ path: str({ max: 1000 }) })),
	},
	ticks: {
		run: {
			label: messages.message("tickRun"),
			for: "agents",
			gives: ["route", "report"],
			atLeast: viewer,
		},
		look: { label: messages.message("tickLook"), gives: ["setup", "resting", "file"], atLeast: viewer },
		configure: {
			label: messages.message("tickConfigure"),
			gives: [
				"look",
				"addAlias",
				"removeAlias",
				"setModel",
				"addProvider",
				"removeProvider",
				"setProvider",
				"pin",
				"rest",
				"wake",
			],
		},
		keep: { label: messages.message("tickFile"), for: "people", gives: ["look", "keepIn"] },
	},
	input: obj({}),
});

/** The gateway's page: its aliases with who answers each now, and its providers. */
export const GatewayView = gatewayPlugin.view("overview");

/** A gateway's id. */
export type GatewayId = IdOf<typeof GatewayKind>;
export const GatewayId = str<GatewayId>();

/** The environment value that tells a request's worker code which gateway it is of. */
export const GATEWAY_ENV = "PEDROKLEIN_GATEWAY";
