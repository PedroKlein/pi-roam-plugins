// What the facets share: which plugins are here, what an owner's page asks of this device, the place Guide's sessions
// are in with the scripted agent they run on, and what makes a session one of Guide's.
import {
	arr,
	bool,
	editor,
	type IdOf,
	lit,
	method,
	nul,
	obj,
	oneOf,
	Server,
	SessionId,
	type Static,
	str,
	ThingId,
	union,
	viewer,
	WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { ModelChoice } from "@earendil-works/pi-roam/v1/harness";
import { type ModelId, ModelProvider, type ProviderTypeId } from "@earendil-works/pi-roam/v1/providers";
import { messages } from "./messages.ts";
import { guidePlugin } from "./plugin.ts";
import { Need, Pictured, PluginId } from "./src/catalog.ts";

const Standing = obj({ id: PluginId, state: oneOf("on", "off", "missing") });

/** Which of the plugins run on this Pi. For everyone signed in. */
export const Shelf = guidePlugin.remote("shelf", {
	version: 2,
	params: {},
	hostAddress: () => Server(),
	admission: obj({}),
	state: { plugins: arr(Standing) },
	methods: {
		/** A picture as a `data:` address; `null` where the plugin's folder isn't beside Guide's. */
		picture: method(obj({ id: Pictured }), union([str(), nul()])),
		/** Whether agents can search with the Web of the whole Pi: it has a key, or a provider that needs none. */
		canSearch: method(obj({}), bool()),
		/** The caller's own place for Guide's sessions; `null` until they have one. */
		home: method(obj({}), union([WorkspaceId, nul()])),
	},
});

export const Checked = obj({ need: Need, here: bool() });

export const GatewayName = obj({ alias: str(), providers: arr(str()) });

/** What Guide looks up on this device. For owners. */
export const Bench = guidePlugin.remote("bench", {
	version: 2,
	params: {},
	hostAddress: () => Server(),
	admission: obj({}),
	state: {},
	methods: {
		/** The plugin's folder beside Guide's, to install it from; `null` where there is none. */
		folder: method(obj({ id: PluginId }), union([str(), nul()])),
		check: method(obj({ id: PluginId }), arr(Checked)),
		/** The names the gateway `thing` gives, each with the providers that answer for it, in their order. */
		names: method(obj({ thing: ThingId }), arr(GatewayName)),
	},
});

/** Someone's place for the demo and the setups. */
export const Home = guidePlugin.workspace("home", {
	leaf: false,
	make: { atLeast: editor, for: "people" },
	input: obj({}),
});

/** The parts of the demo, by the plugin each shows. */
export const CHAPTERS = ["ask", "plan", "mockups", "guard"] as const;

export const Chapter = oneOf(...CHAPTERS);

export type Chapter = Static<typeof Chapter>;

export const Step = oneOf("begin", "ask", "guard", "choose", "name", "end");

/** How far a session of Guide's is. The demo goes over `ask` and `guard`, a setup over `choose` and `name`. */
export type Step = Static<typeof Step>;

/** What an agent sets up with a person: the gateway `thing`, or places in the profile `place`. */
export const Setup = union([
	obj({ kind: lit("gateway"), thing: ThingId }),
	obj({ kind: lit("places"), place: WorkspaceId }),
]);

export type Setup = Static<typeof Setup>;

export const Tour = union([obj({ kind: lit("demo"), chapters: arr(Chapter) }), Setup]);

/** What a session of Guide's is for. */
export type Tour = Static<typeof Tour>;

/** Makes a session one of Guide's: what it is for, and how far its agent is. */
export const Run = guidePlugin.thing("run", {
	version: 3,
	input: obj({ tour: Tour, folder: str() }),
	state: { tour: Tour, step: Step },
	methods: { reach: method(obj({ step: Step })) },
	ticks: {
		see: { label: messages.message("tickSee"), gives: ["tour", "step"], atLeast: viewer },
		tell: { label: messages.message("tickReach"), for: "agents", gives: ["see", "reach"], atLeast: editor },
	},
});

/** The scripted agent of a `Home`, a model provider with one model, and what starts Guide's sessions there. */
export const Stage = guidePlugin.thing("stage", {
	implements: ModelProvider,
	version: 2,
	input: obj({}),
	methods: {
		/** Makes the demo's session. */
		demo: method(obj({}), SessionId),
		/** Makes the session of a setup, on a real model. */
		setUp: method(obj({ setup: Setup, model: ModelChoice }), SessionId),
	},
	ticks: {
		direct: {
			label: messages.message("tickDirect"),
			for: "people",
			gives: ["demo", "setUp"],
			atLeast: editor,
		},
	},
});

export type StageId = IdOf<typeof Stage>;

export const GuideApp = guidePlugin.view("app");

export const SCRIPTED_PROVIDER = "guide" as ProviderTypeId;

/** The scripted agent, as a model. */
export const SCRIPTED = {
	id: "scripted" as ModelId,
	name: "Scripted agent",
	api: "guide",
	provider: SCRIPTED_PROVIDER,
	baseUrl: "http://localhost:0",
	reasoning: false,
	input: ["text" as const],
	cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
	contextWindow: 128_000,
	maxTokens: 16_384,
};

/** The environment value that tells the scripted agent which chapters to play. */
export const CHAPTERS_ENV = "PEDROKLEIN_GUIDE_CHAPTERS";
