// A Pi Roam with Guard and a scripted model, for the tests.
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import {
	type Ctx,
	BACKGROUND_CONTEXT as context,
	type FolderPath,
	type IdOf,
	idOf,
	PI_WORKSPACE,
	type PiRoamPrincipal,
	Request,
	type RequestId,
	RequestInbox,
	type Rung,
	type SessionId,
	sessionOf,
	ThingsList,
	until,
	uuidv7,
	type WorkspaceId,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import { Project } from "@earendil-works/pi-roam/v1/coding";
import { makeThing, makeWorkspace, Things } from "@earendil-works/pi-roam/v1/server";
import { AgentConversation, AgentKind, SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import {
	callAnswer,
	ids,
	owner as machineOwner,
	type PagePerson,
	person,
	TEST_MODEL_PROVIDER,
	type TestServer,
	testModelProvider,
	testServer,
	within,
} from "@earendil-works/pi-roam/v1/testing";
import type { ConversationView, EntryRecord } from "@earendil-works/pi-roam/v1/web";
import { type GuardAnswer, type GuardInput, GuardKind, type GuardSettings } from "../contract.ts";

export const PLUGINS = [fileURLToPath(new URL("../", import.meta.url)), TEST_MODEL_PROVIDER];

type RootCtx = Ctx<PiRoamPrincipal>;

interface Call {
	readonly tool: string;
	readonly args: object;
}

export interface Asked {
	readonly request: RequestId;
	readonly input: GuardInput;
	answer(answer: GuardAnswer): Promise<unknown>;
	decline(): Promise<unknown>;
}

export class World {
	server: TestServer;
	readonly owner: PagePerson;
	readonly folder: FolderPath;
	readonly home: WorkspaceId;

	private constructor(server: TestServer, owner: PagePerson, folder: FolderPath, home: WorkspaceId) {
		this.server = server;
		this.owner = owner;
		this.folder = folder;
		this.home = home;
	}

	static async open(started?: TestServer): Promise<World> {
		const folder = ids.folder(await mkdtemp(join(tmpdir(), "guard-")));
		const server = started ?? (await testServer({ plugins: PLUGINS }, context));
		const owner = await machineOwner(server, context);

		const home = await server.host.root(async (ctx) => {
			const things = await ctx.get(Things, {});
			const by = { kind: "person", person: owner.person } as const;
			const pi = await things.pi({}, ctx);

			const made = await makeWorkspace(
				things,
				Project,
				{ workspace: pi, name: "payments-api", input: { folder }, by },
				ctx,
			);

			return made.workspace;
		}, context);

		return new World(server, owner, folder, home);
	}

	async close(): Promise<void> {
		await this.server.close(context);
		await rm(this.folder, { recursive: true, force: true });
	}

	async restart(): Promise<void> {
		this.server = await this.server.restart(context);
	}

	/** Runs `run` as `who`, the owner if nobody is named. */
	async as<T>(run: (ctx: RootCtx) => Promise<T>, who = this.owner): Promise<T> {
		return (await this.server.client(who, context)).root(run, context);
	}

	async until(met: () => boolean): Promise<void> {
		const end = Date.now() + 10_000;

		while (!met()) {
			if (Date.now() > end) {
				throw new Error("it never came true");
			}

			await new Promise((resolve) => setTimeout(resolve, 50));
		}
	}

	/** A session whose model answers with `script`, "Done." after its last call, sent a first message. */
	async session(script: readonly (Call | string)[]): Promise<GuardedSession> {
		const answers = [...script, "Done."].map((step) =>
			typeof step === "string" ? step : callAnswer(step.tool, step.args as never),
		);

		const provider = await testModelProvider(
			this.server,
			{ workspace: this.home, by: this.owner, script: answers },
			context,
		);

		const id = await this.server.host.root(async (ctx) => {
			const things = await ctx.get(Things, {});
			const by = { kind: "person", person: this.owner.person } as const;
			const input = { model: { provider, model: ids.model("faux-1"), thinking: "off" } } as const;
			const at = { workspace: this.home, name: "Errands", input, by };
			const made = await makeWorkspace(things, SessionWorkspace, at, ctx);

			return sessionOf(made.workspace);
		}, context);

		const session = new GuardedSession(this, id);
		await session.send();

		return session;
	}

	/** The question waiting for `who`, once there is one other than `after`. */
	async asked(after?: RequestId, who = this.owner): Promise<Asked> {
		return this.as(async (ctx) => {
			const inbox = await ctx.get(RequestInbox, {});
			const watching = await inbox.revision.watch(ctx);

			try {
				for (;;) {
					const revision = inbox.revision.value;
					const { rows } = await inbox.actionablePage({ limit: 10 }, ctx);
					const row = rows.find(({ request }) => request !== after);

					if (row !== undefined) {
						const { request } = row;
						const view = await (await ctx.get(Request, { request })).read?.({}, ctx);

						return {
							request,
							input: view?.input as GuardInput,
							answer: async (answer) =>
								this.as(async (as) => (await as.get(Request, { request })).answer?.({ answer }, as), who),
							decline: async () =>
								this.as(async (as) => (await as.get(Request, { request })).decline?.({}, as), who),
						};
					}

					await until(inbox.revision, (now) => now !== revision, within("a question", ctx));
				}
			} finally {
				await watching.stop();
			}
		}, who);
	}

	/** How many questions wait for `who`. */
	async waiting(who = this.owner): Promise<number> {
		return this.as(async (ctx) => (await ctx.get(RequestInbox, {})).count({}, ctx), who);
	}

	/** Gives the project a Guard of its own. */
	async guardHere(settings: GuardSettings): Promise<void> {
		await this.server.host.root(async (ctx) => {
			const things = await ctx.get(Things, {});
			const by = { kind: "person", person: this.owner.person } as const;
			await makeThing(things, GuardKind, { workspace: this.home, name: "Guard", input: { settings }, by }, ctx);
		}, context);
	}

	/** Someone else who works in the project. */
	async person(name: string, role: Rung): Promise<PagePerson> {
		return person(this.server, { name, in: [this.home], role }, context);
	}

	/** Takes back what `session` was allowed under `rule`, as `who`. */
	async takeBack(session: SessionId, rule: string, who: PagePerson): Promise<void> {
		const thing = await this.as(guardId);

		await this.as(async (ctx) => {
			const own = withTicks(await ctx.get(GuardKind.contract, { workspace: this.home, thing }), "own");
			assert.ok(own);
			await own.takeBack({ session, rules: [rule] }, ctx);
		}, who);
	}

	/** Runs `use` with the Guard that came with the plugin, as the owner holds it. */
	async guard<T>(use: (guard: OwnGuard, ctx: RootCtx) => T | Promise<T>): Promise<T> {
		return this.as(async (ctx) => use(await ownGuard(ctx), ctx));
	}
}

type OwnGuard = Awaited<ReturnType<typeof ownGuard>>;

/** The Guard that came with the plugin. */
export async function guardId(ctx: RootCtx): Promise<IdOf<typeof GuardKind>> {
	const { list } = await ctx.get(ThingsList, { workspace: PI_WORKSPACE, kind: GuardKind.name, from: "" });
	const [row] = (await until(list, ({ rows }) => rows.length > 0, within("the Guard", ctx))).rows;
	const thing = row === undefined ? undefined : idOf(GuardKind, row);

	if (thing === undefined) {
		throw new Error("no Guard came with the plugin");
	}

	return thing;
}

async function ownGuard(ctx: RootCtx) {
	const thing = await guardId(ctx);
	const guard = await ctx.get(GuardKind.contract, { workspace: PI_WORKSPACE, thing });
	const read = withTicks(guard, "read");
	const edit = withTicks(guard, "edit");

	if (read === undefined || edit === undefined) {
		throw new Error("the owner may not change the Guard");
	}

	return { read, edit };
}

export class GuardedSession {
	readonly id: SessionId;
	private readonly world: World;
	private sends = 0;

	constructor(world: World, id: SessionId) {
		this.world = world;
		this.id = id;
	}

	async send(text = "Go.", who = this.world.owner): Promise<void> {
		this.sends += 1;

		await this.world.as(async (ctx) => {
			const feed = withTicks(await this.main(ctx), "send");
			await feed?.submit({ parts: [text], whenBusy: "steer", requestId: uuidv7() }, ctx);
		}, who);
	}

	/** Waits for the answer to the last message; the text of the last tool result by then. */
	async done(): Promise<string> {
		return this.world.as(async (ctx) => {
			const read = withTicks(await this.main(ctx), "read");

			if (read === undefined) {
				throw new Error("the owner may not read the conversation");
			}

			const ended = (view: unknown): boolean =>
				entriesOf(view).filter((entry) => entry.kind === "pi.assistant" && textOf(entry) === "Done.").length >=
				this.sends;

			const view = await until(read.view, ended, within("the answer", ctx));
			const last = entriesOf(view).findLast(({ kind }) => kind === "pi.tool-result");

			return last === undefined ? "" : textOf(last);
		});
	}

	private async main(ctx: RootCtx) {
		const things = await ctx.get(ThingsList, { workspace: this.id, kind: AgentKind.name, from: "" });
		const [row] = (await until(things.list, ({ rows }) => rows.length > 0, within("the agent", ctx))).rows;
		const thing = row === undefined ? undefined : idOf(AgentKind, row);

		if (thing === undefined) {
			throw new Error("the session has no agent");
		}

		const agent = await ctx.get(AgentKind.contract, { workspace: this.id, thing });
		const conversation = await until(agent.main, (key) => key !== null, within("the conversation", ctx));

		if (conversation === null) {
			throw new Error("the session has no conversation");
		}

		return ctx.get(AgentConversation, { session: this.id, conversation });
	}
}

const entriesOf = (view: unknown): readonly EntryRecord[] => (view as ConversationView | null)?.entries ?? [];

function textOf(entry: EntryRecord): string {
	const message = entry.model?.[0];

	return message?.role === "assistant" || message?.role === "toolResult"
		? message.content.map((part) => (part.type === "text" ? part.text : "")).join("")
		: "";
}
