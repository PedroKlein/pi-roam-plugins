// A Pi with a gateway over two backends, each a local HTTP server answering as a test says, and a session on an alias.
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import {
	type Ctx,
	BACKGROUND_CONTEXT as context,
	type FolderPath,
	idOf,
	type KindName,
	type PiRoamPrincipal,
	type SessionId,
	sessionOf,
	ThingsList,
	until,
	uuidv7,
	Workspace,
	type WorkspaceId,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import { Project } from "@earendil-works/pi-roam/v1/coding";
import type { ModelId, ProviderId } from "@earendil-works/pi-roam/v1/providers";
import { FileVaultKind } from "@earendil-works/pi-roam/v1/secrets";
import { makeThing, makeWorkspace, OneThing, Things } from "@earendil-works/pi-roam/v1/server";
import { AgentConversation, AgentKind, SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import {
	ids,
	owner as machineOwner,
	type PagePerson,
	TEST_MODEL_PROVIDER,
	type TestServer,
	testServer,
	within,
} from "@earendil-works/pi-roam/v1/testing";
import type { ConversationView } from "@earendil-works/pi-roam/v1/web";
import { type GatewayId, GatewayKind } from "../contract.ts";

export const PLUGINS = [
	fileURLToPath(new URL("../", import.meta.url)),
	fileURLToPath(new URL("../../../testing/gateway-backend/", import.meta.url)),
	TEST_MODEL_PROVIDER,
];

/** How an endpoint answers one request. */
export type Answering = (response: ServerResponse, request: IncomingMessage) => void;

export interface Endpoint {
	readonly provider: ProviderId;
	/** Its second model; the alias runs on the other. */
	readonly small: ModelId;
	/** The models asked for, in order. */
	readonly asked: string[];
	/** Its first request. */
	readonly request: Promise<unknown>;
	answer: Answering;
}

export interface World {
	readonly server: TestServer;
	readonly owner: PagePerson;
	readonly home: WorkspaceId;
	readonly gateway: GatewayId;
	readonly first: Endpoint;
	readonly second: Endpoint;
	/** Makes another provider in the project. */
	endpoint(name: string): Promise<Endpoint>;
	asOwner<T>(fn: (ctx: Ctx<PiRoamPrincipal>) => Promise<T>): Promise<T>;
	gatewayAs<T>(fn: (ref: Configurable, ctx: Ctx<PiRoamPrincipal>) => Promise<T>): Promise<T>;
	session(alias?: string): Promise<Asking>;
	/** Deletes `thing`. */
	remove(thing: ProviderId): Promise<void>;
}

type Configurable = Awaited<ReturnType<typeof configurable>>;

export interface Answered {
	readonly text: string;
	readonly provider: string;
	readonly model: string;
	readonly stopReason: string;
	readonly error: string | undefined;
}

export interface Asking {
	readonly session: SessionId;
	readonly workspace: WorkspaceId;
	/** Sends `text` and answers the message the turn ends on. */
	ask(text: string): Promise<Answered>;
}

export const BACKEND = "pedroklein.test-backend.backend" as KindName;

export const HEAVY = ids.model("heavy-1");

/** `value`, which the test knows is there. */
export function must<T>(value: T): NonNullable<T> {
	assert.ok(value !== null && value !== undefined);

	return value;
}

/** Streams `text` as an OpenAI-style endpoint does. */
export function says(text: string): Answering {
	return (response) => {
		stream(response, text);
		response.end('data: {"id":"1","choices":[{"index":0,"delta":{},"finish_reason":"stop"}]}\n\ndata: [DONE]\n\n');
	};
}

/** Streams `text`, then drops the connection. */
export function breaksAfter(text: string): Answering {
	return (response) => {
		stream(response, text);
		setTimeout(() => response.destroy(), 50);
	};
}

export function fails(status: number, message: string, headers: Record<string, string> = {}): Answering {
	return (response) => {
		response.writeHead(status, { "content-type": "application/json", "x-should-retry": "false", ...headers });
		response.end(JSON.stringify({ error: { message } }));
	};
}

function stream(response: ServerResponse, text: string): void {
	response.writeHead(200, { "content-type": "text/event-stream" });
	const delta = { role: "assistant", content: text };
	response.write(`data: ${JSON.stringify({ id: "1", choices: [{ index: 0, delta, finish_reason: null }] })}\n\n`);
}

/** What ends a world: a test, or what several share. */
export interface Cleaning {
	after(clean: () => unknown): void;
}

/** A world on a server of its own, or on `opened` (a page's), which its opener closes. */
export async function world(t: Cleaning, opened?: TestServer): Promise<World> {
	const folder = await mkdtemp(join(tmpdir(), "pi-roam-gateway-"));
	t.after(async () => rm(folder, { recursive: true, force: true }));
	const server = opened ?? (await testServer({ plugins: PLUGINS }, context));

	if (opened === undefined) {
		t.after(async () => server.close(context));
	}

	// Roam makes its vault after the start, and refuses to save a sign-in before that.
	await server.host.root(async (ctx) => {
		const vault = await ctx.get(OneThing, { kind: FileVaultKind.name });
		await until(vault.thing, (id) => id !== "", within("the vault", ctx));
	}, context);

	const owner = await machineOwner(server, context);
	const by = { kind: "person", person: owner.person } as const;

	const home = await server.host.root(async (ctx) => {
		const things = await ctx.get(Things, {});
		const pi = await things.pi({}, ctx);
		const input = { folder: folder as FolderPath };

		return (await makeWorkspace(things, Project, { workspace: pi, name: "Home", input, by }, ctx)).workspace;
	}, context);

	const asOwner: World["asOwner"] = async (fn) => (await server.client(owner, context)).root(fn, context);

	const endpoint = async (name: string): Promise<Endpoint> => {
		const asked: string[] = [];
		const arrived = Promise.withResolvers<unknown>();

		const http = createServer((request, response) => {
			let body = "";

			request.on("data", (chunk: Buffer) => {
				body += chunk.toString();
			});

			request.on("end", () => {
				asked.push((JSON.parse(body) as { model: string }).model);
				arrived.resolve(undefined);
				made.answer(response, request);
			});
		});

		await new Promise<void>((listening) => {
			http.listen(0, "127.0.0.1", listening);
		});

		t.after(() => {
			http.closeAllConnections();
			http.close();
		});

		const input = {
			baseUrl: `http://127.0.0.1:${String((http.address() as AddressInfo).port)}/v1`,
			key: `key-of-${name}`,
			models: [ids.model(`${name}-large`), ids.model(`${name}-small`)],
		};

		const provider = await asOwner(async (ctx) => {
			const make = must(withTicks(await ctx.get(Workspace, { workspace: home }), "make"));

			return (await make.makeThing({ kind: BACKEND, name, input }, ctx)).thing as string as ProviderId;
		});

		const made: Endpoint = {
			provider,
			small: ids.model(`${name}-small`),
			asked,
			request: arrived.promise,
			answer: says(`${name} here`),
		};

		return made;
	};

	const first = await endpoint("first");
	const second = await endpoint("second");

	const gateway = await server.host.root(
		async (ctx) =>
			(
				await makeThing(
					await ctx.get(Things, {}),
					GatewayKind,
					{ workspace: home, name: "Gateway", input: {}, by },
					ctx,
				)
			).thing,
		context,
	);

	const gatewayAs: World["gatewayAs"] = async (fn) =>
		asOwner(async (ctx) => fn(await configurable(home, gateway, ctx), ctx));

	await gatewayAs(async (ref, ctx) => {
		await ref.setModel({ alias: HEAVY, provider: first.provider, model: ids.model("first-large") }, ctx);
		await ref.setModel({ alias: HEAVY, provider: second.provider, model: ids.model("second-large") }, ctx);
		await until(ref.models, ({ rows }) => rows.length === 1, within("the alias offered", ctx));
	});

	const session: World["session"] = async (alias = HEAVY) => {
		const at = await server.host.root(async (ctx) => {
			const model = { provider: gateway, model: alias as ModelId, thinking: "off" } as const;
			const make = { workspace: home, name: "Errands", input: { model }, by };

			return (await makeWorkspace(await ctx.get(Things, {}), SessionWorkspace, make, ctx)).workspace;
		}, context);

		return {
			session: sessionOf(at),
			workspace: at,
			ask: async (text) =>
				asOwner(async (ctx) => {
					const things = await ctx.get(ThingsList, { workspace: at, kind: AgentKind.name, from: "" });
					const { rows } = await until(things.list, (list) => list.rows.length > 0, within("the agent", ctx));
					const row = must(rows[0]);
					const agent = await ctx.get(AgentKind.contract, { workspace: at, thing: must(idOf(AgentKind, row)) });
					const main = must(await until(agent.main, (key) => key !== null, within("the conversation", ctx)));
					const feed = await ctx.get(AgentConversation, { session: sessionOf(at), conversation: main });
					const read = must(withTicks(feed, "read"));

					const view = async (done: (now: ConversationView) => boolean): Promise<unknown> =>
						until(read.view, (now) => now !== null && done(now as ConversationView), within("the turn", ctx));

					const before = answersOf(
						(await until(read.view, (now) => now !== null, within("the view", ctx))) as ConversationView,
					).length;

					await must(withTicks(feed, "send")).submit(
						{ parts: [text], whenBusy: "steer", requestId: uuidv7() },
						ctx,
					);

					const settled = await view((now) => answersOf(now).length > before);

					return must(answersOf(settled as ConversationView).at(-1));
				}),
		};
	};

	const remove: World["remove"] = async (thing) =>
		asOwner(async (ctx) => {
			await must(withTicks(await ctx.get(Workspace, { workspace: home }), "move")).removeThing({ thing }, ctx);
		});

	return { server, owner, home, gateway, first, second, endpoint, asOwner, gatewayAs, session, remove };
}

async function configurable(home: WorkspaceId, gateway: GatewayId, ctx: Ctx<PiRoamPrincipal>) {
	const ref = await ctx.get(GatewayKind.contract, { workspace: home, thing: gateway });

	return must(withTicks(ref, "configure", "read"));
}

function answersOf(view: ConversationView): Answered[] {
	return view.entries.flatMap((entry) => {
		const message = entry.model?.[0];

		return entry.kind !== "pi.assistant" || message?.role !== "assistant"
			? []
			: [
					{
						text: message.content.map((part) => (part.type === "text" ? part.text : "")).join(""),
						provider: message.provider,
						model: message.model,
						stopReason: message.stopReason,
						error: message.errorMessage,
					},
				];
	});
}
