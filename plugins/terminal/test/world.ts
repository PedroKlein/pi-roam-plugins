// A Pi with a workstream on the shop's machine, a session whose agent answers from a script, and people in it.
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import {
	type Ctx,
	BACKGROUND_CONTEXT as context,
	idOf,
	type PiRoamPrincipal,
	type SessionId,
	sessionOf,
	type ThingId,
	ThingsList,
	until,
	uuidv7,
	type WithTicks,
	type WorkspaceId,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import { type MachineId, ThisDevice } from "@earendil-works/pi-roam/v1/environments";
import type { ConversationKey } from "@earendil-works/pi-roam/v1/harness";
import { makeThing, makeWorkspace, OneThing, Things } from "@earendil-works/pi-roam/v1/server";
import { AgentConversation, AgentKind, SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import type { TerminalId } from "@earendil-works/pi-roam/v1/terminals";
import {
	ids,
	type OpenedPage,
	openPage,
	owner,
	type PagePerson,
	TEST_MODEL_PROVIDER,
	type TestServer,
	targetPath,
	testModelProvider,
	testServer,
	type Viewport,
} from "@earendil-works/pi-roam/v1/testing";
import { Box } from "../../../testing/box/contract.ts";
import { boxPlugin } from "../../../testing/box/plugin.ts";
// eslint-disable-next-line no-restricted-imports -- the tests make a real workstream; Terminal itself imports nothing
import { Workstream } from "../../places/contract.ts";
import { type App, AppsKind, Runner } from "../contract.ts";
import { Terminals } from "../src/roam-terminals.ts";
import { INFRA, type Machine, ORDERS, STOREFRONT, shopMachine } from "./machine.ts";

const TERMINAL = fileURLToPath(new URL("../", import.meta.url));
const PLACES = fileURLToPath(new URL("../../places/", import.meta.url));
const BOX = fileURLToPath(new URL("../../../testing/box/", import.meta.url));

export type Context = Ctx<PiRoamPrincipal>;

export interface World {
	readonly machine: Machine;
	readonly server: TestServer;
	readonly me: PagePerson;
	readonly pi: WorkspaceId;
	/** The workstream, which has the shop's three repos. */
	readonly place: WorkspaceId;
	readonly device: MachineId;
	readonly session: (options?: SessionOptions) => Promise<SessionHere>;
	/** Saves an app for the workstream. */
	readonly save: (app: App) => Promise<void>;
	/** Another computer, whose files only the session's worker gets at. */
	readonly box: () => Promise<MachineId>;
	readonly close: () => Promise<void>;
}

interface SessionOptions {
	readonly answers?: readonly string[];
	readonly folder?: string;
	readonly machine?: MachineId;
}

type Run = WithTicks<typeof Runner, ["read", "send", "configure"]>;

export interface SessionHere {
	readonly session: SessionId;
	/** Works as `who`, the Pi's owner without. */
	readonly as: <T>(work: (runner: Run, ctx: Context) => Promise<T>, who?: PagePerson) => Promise<T>;
	/** Opens a terminal as the page does. */
	readonly open: (name: string, folder?: string) => Promise<TerminalId>;
	/** Lets the session's agent work in another folder from now on. */
	readonly move: (folder: string) => Promise<void>;
	/** The terminal's run once it ended. */
	readonly ended: (terminal: TerminalId) => Promise<number | null>;
	readonly say: (text: string) => Promise<void>;
	/** Waits until the conversation's texts match. */
	readonly hears: (text: RegExp) => Promise<string>;
}

const PLUGINS = [TERMINAL, BOX, TEST_MODEL_PROVIDER];

export async function world(): Promise<World> {
	const machine = await shopMachine();
	const server = await testServer({ plugins: [...PLUGINS, PLACES], bases: "installed" }, context);

	return around({ machine, server, me: await owner(server, context), close: async () => server.close(context) }, true);
}

export interface Page extends World {
	readonly browser: OpenedPage["browser"];
	readonly goTo: (session: SessionId) => Promise<void>;
}

/** The same with a browser, signed in as the Pi's owner. Without Places the session stands in the Pi itself. */
export async function page(viewport: Viewport, hasPlaces = true): Promise<Page> {
	const machine = await shopMachine();

	const opened = await openPage({ plugins: hasPlaces ? [...PLUGINS, PLACES] : PLUGINS, as: owner, viewport }, context);

	const { server, browser, as: me } = opened;
	const made = await around({ machine, server, me, close: async () => opened.close(context) }, hasPlaces);

	return {
		...made,
		browser,
		goTo: async (session) => {
			const path = hasPlaces ? [made.pi, made.place, session] : [made.pi, session];
			await opened.open(targetPath(path, { kind: "workspace", workspace: session }));
			await browser.wait(`document.querySelector('[contenteditable="true"]')`);
		},
	};
}

async function around(
	{ machine, server, me, close }: Pick<World, "machine" | "server" | "me" | "close">,
	hasPlaces: boolean,
): Promise<World> {
	const by = { kind: "person", person: me.person } as const;
	const asServer = async <T>(work: (ctx: Context) => Promise<T>): Promise<T> => server.host.root(work, context);
	const pi = await asServer(async (ctx) => (await ctx.get(Things, {})).pi({}, ctx));

	const workstream = async (ctx: Context): Promise<WorkspaceId> => {
		const at = { workspace: pi, name: "Checkout", input: { repos: [STOREFRONT, ORDERS, INFRA] }, by };

		return (await makeWorkspace(await ctx.get(Things, {}), Workstream, at, ctx)).workspace;
	};

	const place = hasPlaces ? await asServer(workstream) : pi;

	const device = await asServer(
		async (ctx) => (await ctx.get(OneThing, { kind: ThisDevice.name })).thing.value as MachineId,
	);

	const session: World["session"] = async ({
		answers = [],
		folder = machine.storefront,
		machine: on = device,
	} = {}) => {
		const provider = await testModelProvider(server, { workspace: place, by: me, script: answers }, context);
		const model = { provider, model: ids.model("faux-1"), thinking: "off" } as const;
		const location = { kind: "folder", location: { machine: on, folder } } as const;

		const id = await asServer(async (ctx) => {
			const at = { workspace: place, name: "Login sessions", input: { model, location }, by };

			return sessionOf((await makeWorkspace(await ctx.get(Things, {}), SessionWorkspace, at, ctx)).workspace);
		});

		return sessionHere(server, me, id, { machine: on, folder });
	};

	let apps: ThingId | undefined;

	const save: World["save"] = async (app) => {
		apps ??= await asServer(async (ctx) => {
			const at = { workspace: place, name: "Terminal apps", input: {}, by };

			return (await makeThing(await ctx.get(Things, {}), AppsKind, at, ctx)).thing;
		});

		const thing = apps;

		await (await server.client(me, context)).root(async (ctx) => {
			const held = withTicks(await ctx.get(AppsKind.contract, { workspace: place, thing }), "edit");
			assert.ok(held);
			await held.save({ app }, ctx);
		}, context);
	};

	return {
		machine,
		server,
		save,
		me,
		pi,
		place,
		device,
		session,
		box: async () =>
			asServer(async (ctx) => {
				const at = {
					workspace: pi,
					name: "Box",
					input: {},
					by: { kind: "plugin", plugin: boxPlugin.name } as const,
				};

				return (await makeThing(await ctx.get(Things, {}), Box, at, ctx)).thing;
			}),
		close: async () => {
			await close();
			await machine.close();
		},
	};
}

function sessionHere(
	server: TestServer,
	me: PagePerson,
	session: SessionId,
	at: { readonly machine: MachineId; readonly folder: string },
): SessionHere {
	const client = async <T>(who: PagePerson, work: (ctx: Context) => Promise<T>): Promise<T> =>
		(await server.client(who, context)).root(work, context);

	/** The session's main conversation, which is its first. */
	const chat = async (ctx: Context) => ctx.get(AgentConversation, { session, conversation: "1" as ConversationKey });

	return {
		session,
		as: async (work, who = me) =>
			client(who, async (ctx) => {
				const runner = withTicks(await ctx.get(Runner, { session }), "read", "send", "configure");
				assert.ok(runner, "no such tick");

				return work(runner, ctx);
			}),
		open: async (name, folder = at.folder) =>
			client(me, async (ctx) => {
				const terminals = await ctx.get(Terminals, { session });
				const size = { cols: 80, rows: 24 };

				return (await terminals.open({ at: { machine: at.machine, folder }, name, size }, ctx)).terminal;
			}),
		move: async (folder) =>
			client(me, async (ctx) => {
				const list = await ctx.get(ThingsList, { workspace: session, kind: AgentKind.name, from: "" });
				const [row] = (await until(list.list, (now) => now.rows.length > 0, ctx)).rows;
				const thing = row && idOf(AgentKind, row);
				assert.ok(thing);
				const agent = await ctx.get(AgentKind.contract, { workspace: session, thing });
				await withTicks(agent, "configure")?.moveLocation({ location: { machine: at.machine, folder } }, ctx);
			}),
		ended: async (terminal) =>
			client(me, async (ctx) => {
				const { terminals } = await ctx.get(Terminals, { session });

				const { rows } = await until(
					terminals,
					(now) => now.rows.some((row) => row.terminal === terminal && row.run.kind === "ended"),
					ctx,
				);

				const run = rows.find((row) => row.terminal === terminal)?.run;

				return run?.kind === "ended" ? run.exitCode : null;
			}),
		say: async (text) =>
			client(me, async (ctx) => {
				await withTicks(await chat(ctx), "send")?.submit(
					{ parts: [text], whenBusy: "steer", requestId: uuidv7() },
					ctx,
				);
			}),
		hears: async (text) =>
			client(me, async (ctx) => {
				const feed = withTicks(await chat(ctx), "read");
				assert.ok(feed);
				const view = await until(feed.view, (now) => text.test(JSON.stringify(now)), ctx);

				return JSON.stringify(view);
			}),
	};
}
