// What the facets share: a bench for one plugin in a session, with what its last runs found out.
import {
	arr,
	bool,
	EpochMs,
	type IdOf,
	int,
	method,
	nul,
	obj,
	oneOf,
	opt,
	participant,
	type Schema,
	Session,
	SessionId,
	type Static,
	str,
	union,
	unknown,
	viewer,
} from "@earendil-works/pi-roam/v1";
import { ModelId, ProviderId } from "@earendil-works/pi-roam/v1/providers";
import { messages } from "./messages.ts";
import { workbenchPlugin } from "./plugin.ts";
import { AgentsResult, Ask, Compared, RoamResult, Screen, ShipResult, TryResult, UpdateResult } from "./src/results.ts";

export const What = oneOf("try", "update", "agents", "ship", "roam");

/** What a run looks at: the plugin itself, its update, what agents make of it, what is missing, or every plugin. */
export type What = Static<typeof What>;

const Done = <T>(result: Schema<T>) => opt(obj({ at: EpochMs, result }));

export const Folder = str({ min: 1, max: 1000 });

export const Runs = obj({
	try: Done(TryResult),
	update: Done(UpdateResult),
	agents: Done(AgentsResult),
	ship: Done(ShipResult),
	roam: Done(RoamResult),
});

export type Runs = Static<typeof Runs>;

const Failed = obj({ what: What, text: str({ max: 4000 }) });

/** What goes on now. Kept in memory: a restart of Pi ends it. */
export const Live = obj({
	doing: opt(obj({ what: What, step: str(), since: EpochMs })),
	failed: opt(Failed),
	/** Whether a test Pi is there to look around in. */
	open: bool(),
});

export type Live = Static<typeof Live>;

export const Act = union([
	obj({ do: oneOf("start") }),
	obj({ do: oneOf("press"), x: int(), y: int() }),
	obj({ do: oneOf("type"), text: str({ min: 1, max: 1000 }) }),
]);

export type Act = Static<typeof Act>;

export const Models = arr(str({ min: 1, max: 200 }), { min: 1, max: 4 });

export const Asks = arr(Ask, { max: 12 });

export const From = str({ min: 1, max: 200 });

export const Version = str({ min: 1, max: 50, pattern: "^[0-9][0-9A-Za-z.-]*$" });

export const Run = obj({
	what: What,
	/** For `update` and `ship`: a commit, branch or tag to take the version before from. */
	from: opt(From),
	/** For `roam`: the version to try, else the newest. */
	version: opt(Version),
	/** For `agents`, else the ones from before. */
	asks: opt(Asks),
	models: opt(Models),
});

export type Run = Static<typeof Run>;

export const BenchKind = workbenchPlugin.thing("bench", {
	version: 1,
	make: { atLeast: participant },
	input: obj({ folder: Folder }),
	state: { folder: Folder, title: str(), runs: Runs, live: Live },
	methods: {
		/** Starts a run and answers when it ended. It runs the plugin's code, so it takes Work on This device. */
		run: method(Run, obj({ at: EpochMs, failed: opt(str()) })),
		/** A picture of a run, as base64. Empty once a newer run took its place. */
		picture: method(obj({ id: str() }), str()),
		/** A sign-in link to the test Pi, which only this device can open. */
		link: method(obj({}), obj({ url: str() })),
		/** Does something on the test Pi's page, and answers what it shows then. */
		screen: method(obj({ act: opt(Act) }), Screen),
		stop: method(obj({}), nul()),
		/** Agents only: how the plugin compares with its mockup, for the next to last run. */
		compared: method(Compared, nul()),
	},
	ticks: {
		read: {
			label: messages.message("tickRead"),
			gives: ["folder", "title", "runs", "live", "picture"],
			atLeast: viewer,
		},
		use: {
			label: messages.message("tickUse"),
			gives: ["read", "run", "link", "screen", "stop", "compared"],
			atLeast: participant,
		},
	},
});

export type BenchId = IdOf<typeof BenchKind>;

export const BenchId = str<BenchId>();

export const BenchView = workbenchPlugin.view("bench");

/** The test Pi's page with the places a plugin can use, in full size. */
export const TestPiView = workbenchPlugin.view("test-pi");

/** All plugins with another Pi Roam. */
export const PluginsView = workbenchPlugin.view("plugins");

/** A session's models, for the bench to ask: a test Pi has none of its own. */
export const AskedModel = obj({ provider: ProviderId, model: ModelId });

export const ModelAnswers = workbenchPlugin.remote("models", {
	version: 1,
	params: { session: SessionId },
	hostAddress: ({ session }) => Session({ session }),
	admission: obj({}),
	methods: {
		own: method(obj({}), union([AskedModel, nul()])),
		/** Has these models ready to answer. */
		load: method(obj({ models: arr(AskedModel) }), nul()),
		/** One turn of a model on a request as Pi Roam made it, both as they are. */
		answer: method(obj({ model: AskedModel, request: unknown() }), unknown()),
	},
	ticks: { ask: { gives: ["own", "load", "answer"] } },
});
