// A whole Pi Roam with real sessions, three places and a model whose answers a test gives.
import { once } from "node:events";
import { mkdir, mkdtemp, realpath, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import {
	type Ctx,
	BACKGROUND_CONTEXT as context,
	idOf,
	PI_WORKSPACE,
	type PiRoamPrincipal,
	type SessionId,
	sessionOf,
	ThingsList,
	until,
	Workspace,
	type WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { Project } from "@earendil-works/pi-roam/v1/coding";
import { makeThing, makeWorkspace, Things } from "@earendil-works/pi-roam/v1/server";
import { AgentKind, SessionControl, SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import {
	ids,
	owner as machineOwner,
	type OpenedPage,
	openPage,
	type PagePerson,
	type TestServer,
	testServer,
	type Viewport,
	within,
} from "@earendil-works/pi-roam/v1/testing";
import { markOf } from "@earendil-works/pi-roam/v1/web/sessions";
import { BackendKind } from "../../../testing/gateway-backend/contract.ts";
import { Desk, type Destination, type Sent } from "../contract.ts";

const folderOf = (path: string) => fileURLToPath(new URL(path, import.meta.url));

const PLUGINS = [folderOf("../"), folderOf("../../../testing/gateway-backend/"), folderOf("../../ask/")] as const;

const PLACES = folderOf("../../../testing/place-notes/");

type Client = Ctx<PiRoamPrincipal>;

interface Options {
	/** The folder of Places, instead of its stand-in. */
	readonly places?: string;
	/** Opens a browser. */
	readonly viewport?: Viewport;
}

export interface World {
	server: TestServer;
	readonly page: OpenedPage | undefined;
	readonly owner: PagePerson;
	readonly folder: string;
	readonly pi: WorkspaceId;
	readonly setup: WorkspaceId;
	readonly shop: WorkspaceId;
	/** What the model says when it is asked where work belongs, from what it was asked. */
	finds: (asked: string) => object | string | Promise<object>;
	/** What the sessions say next, each once; "It is done." after that. */
	readonly says: string[];
	/** How often it was asked that. */
	asked: number;
	readonly restart: () => Promise<void>;
	/** Waits until nothing is left of a session. */
	readonly gone: (session: SessionId) => Promise<void>;
	readonly close: () => Promise<void>;
}

const REPOS = { tools: "github.com/ada/my-tools", site: "github.com/northwind/storefront" } as const;

export async function newWorld({ places = PLACES, viewport }: Options = {}): Promise<World> {
	const folder = await realpath(await mkdtemp(join(tmpdir(), "send-work-")));
	const notes = join(folder, "notes.json");
	process.env["PLACE_NOTES"] = notes;

	const model = createServer((request, response) => {
		const parts: Buffer[] = [];

		request.on("data", (part: Buffer) => parts.push(part));

		request.on("end", () => {
			const held = Buffer.concat(parts).toString();
			const isFinding = held.includes("<places>");
			world.asked += isFinding ? 1 : 0;

			void Promise.resolve(isFinding ? world.finds(held) : (world.says.shift() ?? "It is done.")).then((said) => {
				response.writeHead(200, { "content-type": "text/event-stream" });
				response.end(streamed(typeof said === "string" ? said : JSON.stringify(said)));
			});
		});
	});

	model.listen(0, "127.0.0.1");
	await once(model, "listening");
	const baseUrl = `http://127.0.0.1:${String((model.address() as AddressInfo).port)}`;

	const plugins = [...PLUGINS, places];

	const page = viewport === undefined ? undefined : await openPage({ plugins, as: machineOwner, viewport }, context);

	const server = page?.server ?? (await testServer({ plugins, bases: "installed" }, context));
	const owner = page?.as ?? (await machineOwner(server, context));
	const by = { kind: "person", person: owner.person } as const;

	const [pi, setup, shop] = await server.host.root(async (ctx) => {
		const things = await ctx.get(Things, {});
		const root = await things.pi({}, ctx);
		const input = { baseUrl, key: "test", models: [ids.model("faux-1")] };
		await makeThing(things, BackendKind, { workspace: root, name: "Test", input, by }, ctx);
		const made: WorkspaceId[] = [];

		for (const name of ["My setup", "Shop"]) {
			const at = join(folder, name);
			await mkdir(at);
			const place = { workspace: root, name, input: { folder: ids.folder(at) }, by };
			made.push((await makeWorkspace(things, Project, place, ctx)).workspace);
		}

		return [root, must(made[0]), must(made[1])];
	}, context);

	await mkdir(join(folder, "my-tools"));

	await writeFile(
		notes,
		JSON.stringify([
			{ workspace: setup, about: "Tools", repos: [{ identity: REPOS.tools, path: join(folder, "my-tools") }] },
			{ workspace: shop, about: "The shop's checkout", repos: [{ identity: REPOS.site, path: "" }] },
		]),
	);

	const world: World = {
		server,
		page,
		owner,
		folder,
		pi,
		setup,
		shop,
		finds: () => ({ place: 0 }),
		asked: 0,
		says: [],
		restart: async () => {
			world.server = await world.server.restart(context);
		},
		gone: async (session) => {
			const ends = performance.now() + 20_000;

			while ((await parentOf(world, session)) !== undefined) {
				if (performance.now() > ends) {
					throw new Error("The session is still there");
				}

				await new Promise((done) => setTimeout(done, 50));
			}
		},
		close: async () => {
			await (page ?? world.server).close(context);
			model.closeAllConnections();
			model.close();
			await rm(folder, { recursive: true, force: true });
		},
	};

	return world;
}

export const as = async <T>(w: World, who: PagePerson, work: (ctx: Client) => Promise<T>): Promise<T> =>
	(await w.server.client(who, context)).root(work, context);

/** What the owner does at their desk. */
export const atDesk = async <T>(
	w: World,
	work: (desk: Awaited<ReturnType<typeof deskIn>>, ctx: Client) => Promise<T>,
	who = w.owner,
): Promise<T> => as(w, who, async (ctx) => work(await deskIn(ctx), ctx));

const deskIn = async (ctx: Client) => ctx.get(Desk, {});

/** Sends `text` and answers how it stands once nothing is under way. */
export const send = async (w: World, text: string, to: Destination | null = null): Promise<Sent> =>
	atDesk(w, async (desk, ctx) => {
		const id = crypto.randomUUID();
		await desk.send({ id, text, to }, ctx);

		return settled(w, id);
	});

export const settled = async (w: World, id: string): Promise<Sent> =>
	atDesk(w, async (desk, ctx) => {
		const find = (all: readonly Sent[]) => all.find((each) => each.id === id && each.state !== "finding");
		const all = await until(desk.sent, (each) => find(each) !== undefined, within(`${id} to settle`, ctx));

		return must(find(all));
	});

export const sentNow = async (w: World, who = w.owner): Promise<readonly Sent[]> =>
	atDesk(w, async ({ sent }, ctx) => until(sent, () => true, ctx), who);

/** The place a session is in; none once it is gone. */
export const parentOf = async (w: World, session: SessionId): Promise<WorkspaceId | undefined> => {
	for (const place of await placesWithSessions(w)) {
		if ((await sessionsIn(w, place)).some((each) => sessionOf(each) === session)) {
			return place;
		}
	}

	return undefined;
};

const placesWithSessions = async (w: World) =>
	as(w, w.owner, async (ctx) => {
		const { children } = await ctx.get(Workspace, { workspace: PI_WORKSPACE });

		return (await until(children, () => true, ctx)).rows.map(({ workspace }) => workspace);
	});

export const folderOfSession = async (w: World, session: SessionId): Promise<string | undefined> =>
	as(w, w.owner, async (ctx) => {
		const { list } = await ctx.get(ThingsList, { workspace: session, kind: AgentKind.name, from: "" });
		const [row] = (await until(list, ({ rows }) => rows.length > 0, within("the agent", ctx))).rows;
		const agent = await ctx.get(AgentKind.contract, { workspace: session, thing: must(row && idOf(AgentKind, row)) });

		return (await until(agent.location, (at) => at !== null, within("its folder", ctx)))?.folder;
	});

/** The sessions in a place. */
export const sessionsIn = async (w: World, workspace: WorkspaceId): Promise<readonly WorkspaceId[]> =>
	as(w, w.owner, async (ctx) => {
		const { children } = await ctx.get(Workspace, { workspace });

		return (await until(children, () => true, ctx)).rows
			.filter(({ kind }) => kind === SessionWorkspace.name)
			.map((row) => row.workspace);
	});

/** Whether a session in `place` shows as unread in the owner's lists. */
export const isUnread = async (w: World, place: WorkspaceId, session: SessionId): Promise<boolean> =>
	as(w, w.owner, async (ctx) => {
		const { children } = await ctx.get(Workspace, { workspace: place });

		const row = (await until(children, () => true, ctx)).rows.find(
			({ workspace }) => sessionOf(workspace) === session,
		);

		return row?.presence.kind === "present" && markOf(row.presence) === "unread";
	});

/** Where a session is, and the last thing it answered once it is done. */
export const answerIn = async (w: World, session: SessionId): Promise<string> =>
	w.server.host.root(
		async (ctx) => {
			const control = await ctx.get(SessionControl, { session });

			for (;;) {
				const { state, answers } = await control.answer({ entries: 9 }, ctx);

				if (state === "idle" && answers.length > 0) {
					return answers.map(({ text }) => text).join("\n");
				}

				await new Promise((done) => setTimeout(done, 20));
			}
		},
		within("an answer", context),
	);

export function must<T>(value: T | null | undefined): T {
	if (value === null || value === undefined) {
		throw new Error("nothing there");
	}

	return value;
}

/** `said` as a model's answer; an answer of `callAnswer` calls its tool. */
function streamed(said: string): string {
	const usage = { prompt_tokens: 9, completion_tokens: 9, total_tokens: 18 };
	const [, args] = /codemode (\{[\s\S]*)$/.exec(said) ?? [];

	const call = {
		index: 0,
		id: crypto.randomUUID(),
		type: "function",
		function: { name: "codemode", arguments: args },
	};

	const lines = [
		{ index: 0, delta: { role: "assistant", ...(args === undefined ? { content: said } : { tool_calls: [call] }) } },
		{ index: 0, delta: {}, finish_reason: args === undefined ? "stop" : "tool_calls" },
	].map((choice) => JSON.stringify({ id: "1", object: "chat.completion.chunk", choices: [choice], usage }));

	return [...lines, "[DONE]"].map((line) => `data: ${line}\n\n`).join("");
}
