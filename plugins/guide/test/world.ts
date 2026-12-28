// A whole Pi Roam with Guide and some of the plugins it shows, for its tests.
import { setTimeout } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import {
	type Ctx,
	BACKGROUND_CONTEXT as context,
	idOf,
	type PiRoamPrincipal,
	Request,
	RequestInbox,
	type SessionId,
	ThingsList,
	until,
	uuidv7,
	type WithTicks,
	Workspace,
	type WorkspaceId,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import { Things } from "@earendil-works/pi-roam/v1/server";
import { AgentConversation, AgentKind } from "@earendil-works/pi-roam/v1/sessions";
import {
	owner as machineOwner,
	type PagePerson,
	type TestServer,
	testServer,
	within,
} from "@earendil-works/pi-roam/v1/testing";
import type { ConversationView, EntryRecord } from "@earendil-works/pi-roam/v1/web";
import { Home, Run, Stage } from "../contract.ts";

type Client = Ctx<PiRoamPrincipal>;

export interface World {
	server: TestServer;
	readonly owner: PagePerson;
	readonly pi: WorkspaceId;
}

export const folderOfPlugin = (id: string): string => fileURLToPath(new URL(`../../${id}/`, import.meta.url));

export async function newWorld(plugins: readonly string[]): Promise<World> {
	const server = await testServer({ plugins: [folderOfPlugin("guide"), ...plugins], bases: "installed" }, context);

	const pi = await server.host.root(async (ctx) => (await ctx.get(Things, {})).pi({}, ctx), context);

	return { server, owner: await machineOwner(server, context), pi };
}

export const as = async <T>(w: World, who: PagePerson, work: (ctx: Client) => Promise<T>): Promise<T> =>
	(await w.server.client(who, context)).root(work, context);

/** `who` gets a place for Guide's sessions, as the page makes it. */
export const newHome = async (w: World, who: PagePerson): Promise<WorkspaceId> =>
	as(w, who, async (ctx) => {
		const make = must(withTicks(await ctx.get(Workspace, { workspace: w.pi }), "make"));

		return (await make.makeWorkspace({ kind: Home.name, name: "Guide", input: {} }, ctx)).workspace;
	});

export const stageOf = async (
	home: WorkspaceId,
	ctx: Client,
): Promise<WithTicks<typeof Stage.contract, readonly ["direct"]>> => {
	const { list } = await ctx.get(ThingsList, { workspace: home, kind: Stage.name, from: "here" });
	const [row] = (await until(list, ({ rows }) => rows.length > 0, within("the scripted agent", ctx))).rows;

	return must(
		withTicks(await ctx.get(Stage.contract, { workspace: home, thing: must(row && idOf(Stage, row)) }), "direct"),
	);
};

export const runOf = async (
	session: SessionId,
	ctx: Client,
): Promise<WithTicks<typeof Run.contract, readonly ["see"]>> => {
	const { list } = await ctx.get(ThingsList, { workspace: session, kind: Run.name, from: "here" });
	const [row] = (await until(list, ({ rows }) => rows.length > 0, within("the run", ctx))).rows;

	return must(
		withTicks(await ctx.get(Run.contract, { workspace: session, thing: must(row && idOf(Run, row)) }), "see"),
	);
};

const feedOf = async (session: SessionId, ctx: Client) => {
	const { list } = await ctx.get(ThingsList, { workspace: session, kind: AgentKind.name, from: "" });
	const [row] = (await until(list, ({ rows }) => rows.length > 0, within("the agent", ctx))).rows;
	const { main } = await ctx.get(AgentKind.contract, { workspace: session, thing: must(row && idOf(AgentKind, row)) });
	const conversation = must(await until(main, (key) => key !== null, within("the conversation", ctx)));

	return ctx.get(AgentConversation, { session, conversation });
};

export const write = async (w: World, session: SessionId, text: string): Promise<unknown> =>
	as(w, w.owner, async (ctx) =>
		must(withTicks(await feedOf(session, ctx), "send")).submit(
			{ parts: [text], whenBusy: "steer", requestId: uuidv7() },
			ctx,
		),
	);

/** Everything `session` holds, once `text` is in it. */
export const talkWith = async (w: World, session: SessionId, text: string): Promise<string> =>
	as(w, w.owner, async (ctx) => {
		const { view } = must(withTicks(await feedOf(session, ctx), "read"));

		return said(await until(view, (shown) => said(shown).includes(text), within(text, ctx)));
	});

const said = (shown: unknown): string =>
	((shown as ConversationView | null)?.entries ?? [])
		.map((entry) => `${entry.kind}: ${entry.kind === "pi.system" ? JSON.stringify(entry) : textOf(entry)}`)
		.join("\n");

function textOf(entry: EntryRecord): string {
	const content = entry.model?.[0]?.content ?? "";

	return typeof content === "string"
		? content
		: content.map((part) => (part.type === "text" ? part.text : "")).join("");
}

/** Answers the first open request of the owner's Inbox; `null` declines it. */
export const answerFirst = async (w: World, answer: unknown): Promise<unknown> =>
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

export function must<T>(value: T | null | undefined): T {
	if (value === null || value === undefined) {
		throw new Error("nothing there");
	}

	return value;
}
