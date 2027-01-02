// A test Pi of its own with one plugin in it: made-up people, a place, a session and what the plugin can make there.
import { existsSync } from "node:fs";
import { basename, join } from "node:path";
import { pathToFileURL } from "node:url";
import { inspect } from "node:util";
import {
	BACKGROUND_CONTEXT as context,
	type KindName,
	type SessionId,
	SIGN_IN_STORAGE,
	sessionOf,
	type ThingId,
	type WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { makeWorkspace, ThingKinds, Things } from "@earendil-works/pi-roam/v1/server";
import { SignIns } from "@earendil-works/pi-roam/v1/server/sign-in";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import {
	Browser,
	ids,
	type OpenedPage,
	owner,
	Place,
	person,
	TEST_MODEL_PROVIDER,
	TEST_PLACES,
	type TestServer,
	targetPath,
	testModelProvider,
	testServer,
	thingsStore,
} from "@earendil-works/pi-roam/v1/testing";
import type { Plugin } from "./plugins.ts";

export type Who = OpenedPage["as"];

export interface World {
	readonly server: TestServer;
	readonly origin: string;
	readonly owner: Who;
	readonly pi: WorkspaceId;
	readonly place: WorkspaceId;
	readonly session: SessionId;
	/** The address of the session's chat. */
	readonly chat: string;
	readonly things: readonly Made[];
	readonly views: readonly View[];
}

export interface Made {
	readonly kind: string;
	readonly thing: ThingId;
}

/** A page worth a picture, and what to press there first. */
export interface View {
	readonly title: string;
	readonly path: string;
	readonly press?: readonly string[];
}

/** What a plugin's `test/scene.ts` gets, and may answer: its own things, and the pages to show. */
export interface SceneArgs extends Omit<World, "views" | "things" | "origin"> {
	/** The address of the session, with a thing beside the chat. */
	readonly path: (thing?: ThingId) => string;
}

type Scene = (args: SceneArgs) => Promise<{ readonly views?: readonly View[] } | undefined>;

export const ANSWER = "The checkout is on staging. It waits for one more look.";

export const SCENE = join("test", "scene.ts");

export async function start(plugins: readonly string[], dataDir?: string): Promise<TestServer> {
	return testServer(
		{
			plugins: [...plugins, ...(hasTestPlaces(plugins) ? [TEST_PLACES] : []), TEST_MODEL_PROVIDER],
			bases: "installed",
			...(dataDir === undefined ? {} : { dataDir }),
		},
		context,
	);
}

/** Pi Roam refuses its own test places beside a plugin whose folder is called `places` too. */
const hasTestPlaces = (plugins: readonly string[]): boolean => !plugins.some((folder) => basename(folder) === "places");

/** Fills the test Pi: with the plugin's own scene when it has one, else with one of each thing it can make, in `own` or a new session. */
export async function fill(server: TestServer, plugin: Plugin, scene: string, own?: SessionId): Promise<World> {
	const me = await owner(server, context);
	const by = { kind: "person", person: me.person } as const;

	const { pi, place } = await server.host.root(async (ctx) => {
		const things = await ctx.get(Things, {});
		const top = await things.pi({}, ctx);

		if (!hasTestPlaces([plugin.folder])) {
			return { pi: top, place: top };
		}

		const made = await makeWorkspace(things, Place, { workspace: top, name: "Shop", input: {}, by }, ctx);

		return { pi: top, place: made.workspace };
	}, context);

	const script = [ANSWER];
	const provider = await testModelProvider(server, { workspace: place, by: me, script, name: "Pretend" }, context);

	const session =
		own ??
		(await server.host.root(async (ctx) => {
			const model = { provider, model: ids.model("faux-1"), thinking: "off" } as const;
			const at = { workspace: place, name: "Release 42", input: { model }, by };

			return sessionOf((await makeWorkspace(await ctx.get(Things, {}), SessionWorkspace, at, ctx)).workspace);
		}, context));

	const path = (thing?: ThingId): string =>
		targetPath(
			[...new Set([pi, place, session])],
			{ kind: "workspace", workspace: session },
			{ kind: "none" },
			thing === undefined ? [] : ["~thing", thing],
		);

	const base = { server, owner: me, pi, place, session, chat: path() };
	const origin = `http://127.0.0.1:${String(server.port)}`;

	if (existsSync(scene)) {
		const { default: play } = (await import(pathToFileURL(scene).href)) as { readonly default: Scene };
		const played = await play({ ...base, path });

		return { ...base, origin, things: [], views: played?.views ?? [{ title: "Session", path: path() }] };
	}

	const things = await oneOfEach(server, plugin, { workspace: session, by });

	return {
		...base,
		origin,
		things,
		views:
			things.length === 0
				? [{ title: "Session", path: path() }]
				: things.map(({ kind, thing }) => ({ title: kind.slice(plugin.name.length + 1), path: path(thing) })),
	};
}

async function oneOfEach(
	server: TestServer,
	{ name: plugin, title }: Plugin,
	at: { readonly workspace: WorkspaceId; readonly by: { readonly kind: "person"; readonly person: Who["person"] } },
): Promise<Made[]> {
	const store = await thingsStore(server.host, context);
	const made: Made[] = [];

	for (const kind of await kindsOf(server, plugin)) {
		try {
			made.push({ kind, thing: await store.make({ ...at, kind, name: title, input: {} }, context) });
		} catch {
			// This kind needs more than a name, or is made another way: the plugin's own scene makes it.
		}
	}

	return made;
}

/** The kinds of things that `plugin` has. */
export async function kindsOf(server: TestServer, plugin: string): Promise<KindName[]> {
	const { value: kinds } = await server.host.registry(ThingKinds, context);

	return [...kinds.keys()].filter((name) => name.startsWith(`${plugin}.`));
}

/** A browser of its own, signed in as `who`. */
export async function signedIn(server: TestServer, who: Who): Promise<Browser> {
	const token = await tokenOf(server, who);
	const browser = await Browser.start();
	browser.allowWarnings("a plugin under test may warn");
	await browser.open(`http://127.0.0.1:${String(server.port)}/_pi-roam/signed-in`);
	await browser.evaluate(`localStorage.setItem(${JSON.stringify(SIGN_IN_STORAGE)}, ${JSON.stringify(token)})`);

	return browser;
}

async function tokenOf(server: TestServer, { person: id, name }: Who): Promise<string> {
	const { token } = await server.host.root(
		async (ctx) =>
			(await ctx.get(SignIns, {})).issue(
				{ person: id, name, provider: "test", subject: id, label: "Workbench", kind: "browser" },
				ctx,
			),
		context,
	);

	return token;
}

export const viewerOf = async ({ server, place }: World): Promise<Who> =>
	person(server, { name: "Vera", in: [place], role: "viewer" }, context);

/** What the test Pi's server says went wrong, in its errors' own words. */
export function errorsOf(server: TestServer): string[] {
	return [...new Set(server.errors.map((error) => wordsOf(error) ?? inspect(error)))];
}

function wordsOf(value: unknown): string | undefined {
	if (value instanceof Error) {
		const { cause, message } = value;

		return cause instanceof Error && !message.includes(cause.message) ? `${message}: ${cause.message}` : message;
	}

	if (typeof value !== "object" || value === null) {
		return undefined;
	}

	return Object.values(value)
		.map(wordsOf)
		.find((words) => words !== undefined);
}
