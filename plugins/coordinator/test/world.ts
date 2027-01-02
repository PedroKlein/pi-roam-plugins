// A whole Pi Roam with real session workers, scripted models and one project, for the tests of coordinators.
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import {
	type Ctx,
	BACKGROUND_CONTEXT as context,
	type FolderPath,
	idOf,
	type JsonValue,
	type PersonId,
	type PiRoamPrincipal,
	Request,
	RequestInbox,
	type SessionId,
	sessionOf,
	type ThingId,
	ThingsList,
	until,
	uuidv7,
	Workspace,
	type WorkspaceId,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import { Project } from "@earendil-works/pi-roam/v1/coding";
import type { MachineId } from "@earendil-works/pi-roam/v1/environments";
import type { Location } from "@earendil-works/pi-roam/v1/harness";
import type { ProviderId } from "@earendil-works/pi-roam/v1/providers";
import { makeThing, makeWorkspace, Things } from "@earendil-works/pi-roam/v1/server";
import { AgentConversation, AgentKind, SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import {
	callAnswer,
	ids,
	owner as machineOwner,
	type PagePerson,
	TEST_MODEL_PROVIDER,
	type TestServer,
	testModelProvider,
	testServer,
	within,
} from "@earendil-works/pi-roam/v1/testing";
import type { ConversationView, EntryRecord } from "@earendil-works/pi-roam/v1/web";
import { BackendKind } from "../../../testing/gateway-backend/contract.ts";
import { Sandbox } from "../../../testing/sandboxes/contract.ts";
import { Desk, type DeskId } from "../contract.ts";

const ROOT = fileURLToPath(new URL("../", import.meta.url));

const BACKEND = fileURLToPath(new URL("../../../testing/gateway-backend/", import.meta.url));

const SANDBOXES = fileURLToPath(new URL("../../../testing/sandboxes/", import.meta.url));

/** This plugin, and the scripted models of these tests. */
export const PLUGINS = [ROOT, BACKEND, TEST_MODEL_PROVIDER] as const;

type Client = Ctx<PiRoamPrincipal>;

export interface World {
	server: TestServer;
	readonly owner: PagePerson;
	readonly folder: FolderPath;
	/** The project the coordinator and its threads are in. */
	readonly place: WorkspaceId;
	readonly session: SessionId;
	readonly desk: DeskId;
}

/** Starts a thread, as a call in a scripted answer. */
export const start = (thread: object): string => `tools.start_thread(${JSON.stringify(thread)})`;

interface Options {
	readonly plugins?: readonly string[];
	readonly shared?: boolean;
	/** New sessions of the project start in a sandbox. */
	readonly sandboxed?: boolean;
}

/** A server whose coordinator says what `coordinator` answers, one a turn, and whose threads say `threads`, or what the
 * model at `baseUrl` does. Without `coordinator` it says the same as its threads. */
export async function newWorld(
	threads: readonly string[] | { readonly baseUrl: string },
	coordinator?: readonly string[],
	{ plugins = [], shared = true, sandboxed = false }: Options = {},
): Promise<World> {
	const all = [...PLUGINS, ...plugins, ...(sandboxed ? [SANDBOXES] : [])];
	const server = await testServer({ plugins: all, bases: "installed" }, context);
	const owner = await machineOwner(server, context);
	const machine = sandboxed ? await sandboxOf(server, owner) : undefined;
	const project = await newProject(server, owner, threads, "Home", machine);
	const session = await chat({ server, owner, ...project }, "Main", { shared });
	const desk = await addDesk(server, owner, session);
	const world = { server, owner, ...project, session, desk };

	if (coordinator !== undefined) {
		await answersWith(world, session, coordinator);
	}

	return world;
}

/** A project whose sessions say `script`, or what the model at `baseUrl` does. */
export async function newProject(
	server: TestServer,
	owner: PagePerson,
	script: readonly string[] | { readonly baseUrl: string },
	name = "Home",
	machine?: MachineId,
): Promise<Pick<World, "folder" | "place">> {
	const folder = ids.folder(await mkdtemp(join(tmpdir(), "coordinator-")));
	const by = { kind: "person", person: owner.person } as const;
	const pi = await piOf(server);
	const model = await modelOf(server, owner, script);

	const place = await server.host.root(async (ctx) => {
		const input = { folder, model, ...(machine === undefined ? {} : { machine }) };

		return (await makeWorkspace(await ctx.get(Things, {}), Project, { workspace: pi, name, input, by }, ctx))
			.workspace;
	}, context);

	return { folder, place };
}

const sandboxOf = async (server: TestServer, { person }: PagePerson): Promise<MachineId> =>
	server.host.root(async (ctx) => {
		const things = await ctx.get(Things, {});
		const at = { workspace: await things.pi({}, ctx), name: "Team sandbox", input: {} };

		return (await makeThing(things, Sandbox, { ...at, by: { kind: "person", person } }, ctx))
			.thing as string as MachineId;
	}, context);

/** Makes `session` a coordinator. */
export const addDesk = async (server: TestServer, owner: PagePerson, session: SessionId): Promise<DeskId> =>
	server.host.root(async (ctx) => {
		const by = { kind: "person", person: owner.person } as const;
		const at = { workspace: session as string as WorkspaceId, name: "Coordinator", input: {}, by };

		return (await makeThing(await ctx.get(Things, {}), Desk, at, ctx)).thing;
	}, context);

export const piOf = async (server: TestServer): Promise<WorkspaceId> =>
	server.host.root(async (ctx) => (await ctx.get(Things, {})).pi({}, ctx), context);

export async function endWorld({ server, folder }: World): Promise<void> {
	await server.close(context);
	await rm(folder, { recursive: true, force: true });
}

const modelOf = async (
	server: TestServer,
	owner: PagePerson,
	says: readonly string[] | { readonly baseUrl: string },
) => {
	const pi = await piOf(server);
	const by = { kind: "person", person: owner.person } as const;

	return "baseUrl" in says ? backend(server, by, pi, says.baseUrl) : scripted(server, owner, pi, says);
};

const scripted = async (server: TestServer, by: PagePerson, workspace: WorkspaceId, script: readonly string[]) => ({
	provider: await testModelProvider(server, { workspace, by, script }, context),
	model: ids.model("faux-1"),
	thinking: "off" as const,
});

const backend = async (
	server: TestServer,
	by: { readonly kind: "person"; readonly person: PersonId },
	workspace: WorkspaceId,
	baseUrl: string,
) => {
	const input = { baseUrl, key: "test", models: [ids.model("faux-1"), ids.model("million-1")] };

	return server.host.root(async (ctx) => {
		const { thing } = await makeThing(
			await ctx.get(Things, {}),
			BackendKind,
			{ workspace, name: "B", input, by },
			ctx,
		);

		return { provider: thing as ThingId as ProviderId, model: ids.model("faux-1"), thinking: "off" as const };
	}, context);
};

/** One answer that makes `calls`, each once the one before settled, and prints what each came to. */
export const script = (...calls: readonly string[]): string =>
	callAnswer("codemode", {
		code: [
			"const out = [];",
			...calls.map((call) => `out.push(await ${call}.then((x) => "ok " + JSON.stringify(x), (e) => "NO " + e));`),
			'return out.join("\\n");',
		].join("\n"),
	});

/** A session the owner starts in the project. */
export const chat = async (
	{ server, owner, place }: Pick<World, "server" | "owner" | "place">,
	name: string,
	input: { readonly shared?: boolean } = {},
): Promise<SessionId> =>
	server.host.root(async (ctx) => {
		const at = { workspace: place, name, input, by: { kind: "person", person: owner.person } } as const;

		return sessionOf((await makeWorkspace(await ctx.get(Things, {}), SessionWorkspace, at, ctx)).workspace);
	}, context);

export const as = async <T>(w: Pick<World, "server">, who: PagePerson, work: (ctx: Client) => Promise<T>): Promise<T> =>
	(await w.server.client(who, context)).root(work, context);

const agentOf = async (session: SessionId, ctx: Client) => {
	const { list } = await ctx.get(ThingsList, { workspace: session, kind: AgentKind.name, from: "" });
	const [row] = (await until(list, ({ rows }) => rows.length > 0, within("the agent", ctx))).rows;

	return ctx.get(AgentKind.contract, { workspace: session, thing: must(row && idOf(AgentKind, row)) });
};

/** The machine and folder `session` works in. */
export const locationOf = async (w: Pick<World, "server" | "owner">, session: SessionId): Promise<Location | null> =>
	as(w, w.owner, async (ctx) =>
		until((await agentOf(session, ctx)).location, (at) => at !== null, within("its folder", ctx)),
	);

const feedOf = async (session: SessionId, ctx: Client) => {
	const { main } = await agentOf(session, ctx);
	const conversation = must(await until(main, (key) => key !== null, within("the conversation", ctx)));

	return ctx.get(AgentConversation, { session, conversation });
};

/** From now on `session` says what `says` answers, or what the model at `baseUrl` does. */
export async function answersWith(
	w: Pick<World, "server" | "owner">,
	session: SessionId,
	says: readonly string[] | { readonly baseUrl: string },
	name = "faux-1",
): Promise<void> {
	const model = { ...(await modelOf(w.server, w.owner, says)), model: ids.model(name) };

	await as(w, w.owner, async (ctx) =>
		must(withTicks(await agentOf(session, ctx), "configure")).setModel({ model }, ctx),
	);
}

/** The owner writes `text` in `session`. */
export const say = async (w: World, session: SessionId, text: string): Promise<unknown> =>
	as(w, w.owner, async (ctx) =>
		must(withTicks(await feedOf(session, ctx), "send")).submit(
			{ parts: [text], whenBusy: "steer", requestId: uuidv7() },
			ctx,
		),
	);

/** What `session` holds, everything its agent was told and said, once `text` is in it. */
export const talkWith = async (w: World, session: SessionId, text: string): Promise<string> =>
	as(w, w.owner, async (ctx) => {
		const { view } = must(withTicks(await feedOf(session, ctx), "read"));

		const said = (shown: unknown): string =>
			((shown as ConversationView | null)?.entries ?? [])
				.map((entry) => `${entry.kind}: ${entry.kind === "pi.system" ? JSON.stringify(entry) : textOf(entry)}`)
				.join("\n");

		return said(
			await soon(
				until(view, (shown) => said(shown).includes(text), ctx),
				() => said(view.value),
			),
		);
	});

/** The sessions of the project by name, once `name` is among them. */
export const sessionCalled = async (w: Pick<World, "server" | "owner" | "place">, name: string): Promise<SessionId> =>
	as(w, w.owner, async (ctx) => {
		const { children } = await ctx.get(Workspace, { workspace: w.place });
		const find = ({ rows }: typeof children.value) => rows.find((row) => row.name === name);
		const list = await until(children, (rows) => find(rows) !== undefined, within(name, ctx));

		return sessionOf(must(find(list)).workspace);
	});

export function must<T>(value: T | null | undefined): T {
	if (value === null || value === undefined) {
		throw new Error("nothing there");
	}

	return value;
}

function textOf(entry: EntryRecord): string {
	const content = entry.model?.[0]?.content ?? "";

	return typeof content === "string"
		? content
		: content.map((part) => (part.type === "text" ? part.text : "")).join("");
}

/** `wait`, or what is there when it takes too long. */
export async function soon<T>(wait: Promise<T>, shown: () => string): Promise<T> {
	let timer: NodeJS.Timeout | undefined;

	const late = new Promise<never>((_done, fail) => {
		timer = globalThis.setTimeout(() => {
			fail(new Error(`Still waiting: ${shown()}`));
		}, 40_000);
	});

	try {
		return await Promise.race([wait, late]);
	} finally {
		clearTimeout(timer);
	}
}

/** The owner answers the first question in their Inbox, or declines it. */
export const answerFirst = async (w: World, answer: unknown): Promise<JsonValue> =>
	as(w, w.owner, async (ctx) => {
		const inbox = await ctx.get(RequestInbox, {});
		const ends = Date.now() + 30_000;

		while (Date.now() < ends) {
			const [row] = (await inbox.actionablePage({ limit: 10 }, ctx)).rows;

			if (row !== undefined) {
				const open = await ctx.get(Request, { request: row.request });

				await (answer === null
					? open.decline?.({}, ctx)
					: open.answer?.({ answer } as Parameters<NonNullable<typeof open.answer>>[0], ctx));

				return row.input;
			}

			await setTimeout(200);
		}

		throw new Error("nothing asked");
	});

/** What a person does with the coordinator from its page. */
export const manage = async <T>(
	w: Pick<World, "server" | "session" | "desk">,
	who: PagePerson,
	work: (desk: NonNullable<Awaited<ReturnType<typeof managed>>>, ctx: Client) => Promise<T>,
): Promise<T> => as(w, who, async (ctx) => work(must(await managed(w, ctx)), ctx));

const managed = async ({ session, desk }: Pick<World, "session" | "desk">, ctx: Client) =>
	withTicks(await ctx.get(Desk.contract, { workspace: session as string as WorkspaceId, thing: desk }), "manage");

/** Summarizes all but the last words of `session`, as a person with `/compact`. */
export const compact = async (w: World, session: SessionId, instructions?: string): Promise<void> =>
	as(w, w.owner, async (ctx) => {
		const agent = await agentOf(session, ctx);
		const conversation = must(agent.main.value);
		const compaction = { keepRecentTokens: 10 };
		await must(withTicks(agent, "configure")).setCompaction({ conversation, compaction }, ctx);
		await must(withTicks(await feedOf(session, ctx), "configure")).compact({ instructions }, ctx);
	});

/** Archives `session` or brings it back, as the owner. */
export const archive = async (
	w: Pick<World, "server" | "owner" | "place">,
	session: SessionId,
	archived: boolean,
): Promise<unknown> =>
	as(w, w.owner, async (ctx) =>
		must(withTicks(await ctx.get(Workspace, { workspace: w.place }), "move")).archiveWorkspace(
			{ workspace: session, archived },
			ctx,
		),
	);
