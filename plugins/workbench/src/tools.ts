// The agents' tools: try a plugin in a test Pi, and read what came out.
import {
	agentTool,
	type Context,
	type Ctx,
	described,
	idOf,
	invalid,
	lit,
	nul,
	obj,
	opt,
	type PiRoamPrincipal,
	type Schema,
	str,
	ThingsList,
	until,
} from "@earendil-works/pi-roam/v1";
import { type ConversationKey, conversationKey } from "@earendil-works/pi-roam/v1/harness";
import { chord } from "@earendil-works/pi-roam/v1/worker";
import {
	answered,
	type CodeModeTool,
	defineTool,
	getThingWith,
	makeAsAgents,
	type OpenHarness,
	type SessionObjects,
} from "@earendil-works/pi-roam/v1/worker/harness";
import {
	Asks,
	type BenchId,
	BenchKind,
	Folder,
	From,
	Models,
	type Run,
	type Runs,
	Version,
	type What,
} from "../contract.ts";
import { AgentsResult, Compared, RoamResult, ShipResult, TryResult, UpdateResult } from "./results.ts";
import { subjectOf, Told } from "./told.ts";

const BY_NAME = (verb: string) => agentTool(BenchKind.name, verb);

/** The prompt cuts it near 110 characters. */
export const WORKBENCH_DESCRIPTION =
	"Before you say a Pi Roam plugin works, try it in a test Pi: pictures, updates on old data, real models.";

/** An agent reads only its first 400 characters. */
export const WORKBENCH_INSTRUCTIONS =
	`After a change to a plugin call ${BY_NAME("try")}, look at each picture, fix the problems and try again. Before it is ` +
	`applied or sent, call ${BY_NAME("update")} and ${BY_NAME("ship")}. People see every result on the Workbench page, so don't ` +
	"repeat it. The plugin's `test/scene.ts` makes its data in the test Pi; without one it gets one thing of each kind.";

const ImageBlock = obj({ type: lit("image"), data: str(), mimeType: str({ max: 100 }) });

const Where = opt(described(Folder, "The plugin's folder. Omit when you work in it."));
const Since = opt(described(From, "A commit, branch or tag with the version before."));

type Harness = () => OpenHarness | undefined;

export function workbenchTools({ here }: SessionObjects, harness: Harness): readonly CodeModeTool[] {
	const session = here.info.value.workspace;

	let looking: Promise<unknown> = Promise.resolve();

	/** The bench for a plugin: the session's own, else a new one. One call at a time, or two at once would make two. */
	const benchFor = async (place: Place, ctx: Ctx<PiRoamPrincipal>): Promise<BenchId> => {
		const bench = looking.then(
			async () =>
				(await found(place.folder, ctx)) ??
				makeAsAgents(
					here,
					undefined,
					BenchKind,
					{ name: await nameFor(place, ctx), input: { folder: place.folder } },
					ctx,
				),
		);

		looking = bench.catch(() => undefined);

		return bench;
	};

	const found = async (folder: string, ctx: Ctx<PiRoamPrincipal>): Promise<BenchId | undefined> => {
		const { list } = await ctx.get(ThingsList, { workspace: session, kind: BenchKind.name, from: "" });
		const { rows } = await until(list, () => true, ctx);

		for (const row of rows) {
			const bench = idOf(BenchKind, row);

			if (bench !== undefined && (await getThingWith(BenchKind, bench, "read", ctx)).folder.value === folder) {
				return bench;
			}
		}

		return undefined;
	};

	const nameFor = async ({ title }: Place, ctx: Ctx<PiRoamPrincipal>): Promise<string> => {
		const { list } = await ctx.get(ThingsList, { workspace: session, kind: BenchKind.name, from: "" });

		return (await until(list, () => true, ctx)).rows.length === 0 ? "Workbench" : `Workbench: ${title}`;
	};

	const known = async (folder: string, ctx: Ctx<PiRoamPrincipal>) => {
		const bench = await found(folder, ctx);

		if (bench === undefined) {
			throw invalid("args", `${folder} wasn't tried in this session yet.`);
		}

		return getThingWith(BenchKind, bench, "use", ctx);
	};

	const placeOf = async (conversation: ConversationKey, folder: string | undefined, context: Context) =>
		placeIn(harness, conversation, folder, context);

	const perform = async <W extends What>(
		{ what, ...options }: Run & { readonly what: W },
		folder: string | undefined,
		conversation: ConversationKey,
		context: Context,
	): Promise<Ran<W>> => {
		const place = await placeOf(conversation, folder, context);

		return chord(async (ctx): Promise<Ran<W>> => {
			const bench = await benchFor(place, ctx);
			const ref = await getThingWith(BenchKind, bench, "use", ctx);
			const { at, failed } = await ref.run({ what, ...options }, ctx);
			const told = { bench, what, at, failed: failed !== undefined };

			if (failed !== undefined) {
				return { told, failed };
			}

			const now = await until(ref.runs, (all) => all[what]?.at === at, ctx);
			const result = now[what]?.result as ResultOf<W> | undefined;

			return { told, ...(result === undefined ? {} : { result }) };
		}, context);
	};

	return [
		defineTool({
			name: "try",
			description:
				"Starts a test Pi with made-up people and data, and takes pictures of the plugin: light, dark, as a Viewer and on " +
				`a phone. Answers \`shots\`, each to be seen with ${BY_NAME("picture")}, and \`problems\`. The test Pi stays open ` +
				"for people.",
			parameters: obj({ folder: Where }),
			structuredOutputSchema: answerWith(TryResult),
			subject: subjectOf,
			execute: async ({ folder, ...options }, { conversationId }, context) =>
				answered(await perform({ what: "try", ...options }, folder, conversationKey(conversationId), context)),
		}),
		defineTool({
			name: "update",
			description:
				"Saves data with the version before, as this Pi runs it or as git has it, and opens it with yours. `sameVersion` " +
				"names what changed its stored shape without a new version: that loses people's data.",
			parameters: obj({ folder: Where, from: Since }),
			structuredOutputSchema: answerWith(UpdateResult),
			subject: subjectOf,
			execute: async ({ folder, ...options }, { conversationId }, context) =>
				answered(await perform({ what: "update", ...options }, folder, conversationKey(conversationId), context)),
		}),
		defineTool({
			name: "agents",
			description:
				"Has real models follow requests with the plugin's tools, and says which tools they used and what an agent reads " +
				"about them. It costs money: a few requests, as a person would say them.",
			parameters: obj({
				folder: Where,
				asks: opt(Asks),
				models: opt(described(Models, 'Models by name, such as "sonnet". Omit for your own.')),
			}),
			structuredOutputSchema: answerWith(AgentsResult),
			subject: subjectOf,
			execute: async ({ folder, ...options }, { conversationId }, context) =>
				answered(await perform({ what: "agents", ...options }, folder, conversationKey(conversationId), context)),
		}),
		defineTool({
			name: "ship",
			description:
				"What the plugin still misses before it goes out: the update, its tests, types, version, pictures and the files " +
				"that name it. Takes a picture before and after.",
			parameters: obj({ folder: Where, from: Since }),
			structuredOutputSchema: answerWith(ShipResult),
			subject: subjectOf,
			execute: async ({ folder, ...options }, { conversationId }, context) =>
				answered(await perform({ what: "ship", ...options }, folder, conversationKey(conversationId), context)),
		}),
		defineTool({
			name: "roam",
			description:
				"Tries every plugin of the repo with another version of Pi Roam, on data saved with the one that runs. Minutes.",
			parameters: obj({ folder: Where, version: opt(described(Version, "The newest without one.")) }),
			structuredOutputSchema: answerWith(RoamResult),
			subject: subjectOf,
			execute: async ({ folder, ...options }, { conversationId }, context) =>
				answered(await perform({ what: "roam", ...options }, folder, conversationKey(conversationId), context)),
		}),
		defineTool({
			name: "picture",
			description: "A picture by its id in `shots`. Show it with `image(result.image)` and never print its `data`.",
			parameters: obj({ id: str(), folder: Where }),
			structuredOutputSchema: obj({ image: ImageBlock }),
			replay: "safe",
			execute: async ({ id, folder }, { conversationId }, context) => {
				const place = await placeOf(conversationKey(conversationId), folder, context);

				const data = await chord(async (ctx) => (await known(place.folder, ctx)).picture({ id }, ctx), context);

				if (data === "") {
					throw invalid("args", "That picture is gone: a newer run took its place.");
				}

				return answered({ image: { type: "image", data, mimeType: "image/webp" } });
			},
		}),
		defineTool({
			name: "compared",
			description:
				"Tells people how the last try compares with the plugin's mockup, once you compared them part by part. `about` " +
				"says what differs.",
			parameters: obj({ compared: Compared, folder: Where }),
			structuredOutputSchema: nul(),
			execute: async ({ folder, compared }, { conversationId }, context) => {
				const place = await placeOf(conversationKey(conversationId), folder, context);
				await chord(async (ctx) => (await known(place.folder, ctx)).compared(compared, ctx), context);

				return answered(null);
			},
		}),
	];
}

const answerWith = <T>(result: Schema<T>) => obj({ told: Told, failed: opt(str()), result: opt(result) });

type ResultOf<W extends What> = NonNullable<Runs[W]>["result"];

// A type, not an interface: only a type is JSON to TypeScript.
type Ran<W extends What> = { told: Told; failed?: string } & { result?: ResultOf<W> };

interface Place {
	readonly folder: string;
	readonly title: string;
}

async function placeIn(
	harness: Harness,
	conversation: ConversationKey,
	said: string | undefined,
	context: Context,
): Promise<Place> {
	const running = harness();
	const location = await running?.location(conversation, context);
	const env = location === undefined ? undefined : await running?.env(location, context);

	if (location === undefined || env === undefined) {
		throw invalid("args", "You work in no folder, so there is no plugin to try.");
	}

	const folder =
		said === undefined ? { ok: true as const, value: location.folder } : await env.absolutePath(said, context);

	const text = folder.ok ? await env.readTextFile(`${folder.value}/plugin.json`, context) : folder;

	if (!folder.ok || !text.ok) {
		throw invalid("args", `${said ?? location.folder} holds no plugin.json. Give the plugin's folder.`);
	}

	const { title, name } = JSON.parse(text.value) as { readonly title?: string; readonly name?: string };

	return { folder: folder.value, title: title ?? name ?? "Plugin" };
}
