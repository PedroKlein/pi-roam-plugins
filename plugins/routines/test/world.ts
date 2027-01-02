// A whole Pi Roam with real session workers, a scripted model and one place, for the tests of routines.
import { mkdir, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach } from "node:test";
import { fileURLToPath } from "node:url";
import {
	type Ctx,
	BACKGROUND_CONTEXT as context,
	type FolderPath,
	idOf,
	type PiRoamPrincipal,
	type Reference,
	Request,
	type RequestId,
	RequestInbox,
	type SessionId,
	sessionOf,
	type ThingId,
	ThingsList,
	until,
	Workspace,
	type WorkspaceId,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import { Project } from "@earendil-works/pi-roam/v1/coding";
import type { ProviderId } from "@earendil-works/pi-roam/v1/providers";
import { makeThing, makeWorkspace, Things } from "@earendil-works/pi-roam/v1/server";
import { AgentConversation, AgentKind, SessionControl, SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import {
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
import {
	type Agent,
	type Check,
	type CommandLine,
	type Draft,
	LIMITS,
	Making,
	type RoamEvent,
	Rules,
	type Run,
	type Schedule,
	type Status,
	type Steps,
	UNUSED,
} from "../contract.ts";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const BACKEND = fileURLToPath(new URL("../../../testing/gateway-backend/", import.meta.url));
const PARTS = fileURLToPath(new URL("../../../testing/routine-parts/", import.meta.url));

type Client = Ctx<PiRoamPrincipal>;

export interface World {
	server: TestServer;
	readonly owner: PagePerson;
	readonly folder: FolderPath;
	readonly place: WorkspaceId;
}

const realNow = Date.now;
const worlds: World[] = [];

// After each test its worlds end, and the clock is right again.
afterEach(async () => {
	Date.now = realNow;

	for (const { server, folder } of worlds.splice(0)) {
		await server.close(context);
		await rm(folder, { recursive: true, force: true });
	}
});

/** A place whose agents say `script`, one answer a turn, the last one again and again, or what the model at `baseUrl` does,
 * with `plugins` beside this one. The place works in the folder `below` its own, for what a run makes beside it. */
export async function newWorld(
	script: readonly string[] = ["All good."],
	baseUrl?: string,
	plugins: readonly string[] = [],
	below?: string,
): Promise<World> {
	const folder = ids.folder(await mkdtemp(join(tmpdir(), "routines-")));

	const server = await testServer(
		{ plugins: [ROOT, PARTS, BACKEND, TEST_MODEL_PROVIDER, ...plugins], bases: "installed" },
		context,
	);

	const owner = await machineOwner(server, context);
	const by = { kind: "person", person: owner.person } as const;
	const pi = await server.host.root(async (ctx) => (await ctx.get(Things, {})).pi({}, ctx), context);

	const provider =
		baseUrl === undefined
			? await testModelProvider(server, { workspace: pi, by: owner, script }, context)
			: await server.host.root(async (ctx) => {
					const input = { baseUrl, key: "test", models: [ids.model("faux-1")] };
					const at = { workspace: pi, name: "Backend", input, by };

					return (await makeThing(await ctx.get(Things, {}), BackendKind, at, ctx)).thing as ThingId as ProviderId;
				}, context);

	const works = below === undefined ? folder : ids.folder(join(folder, below));
	await mkdir(works, { recursive: true });
	const input = { folder: works, model: { provider, model: ids.model("faux-1"), thinking: "off" as const } };

	const place = await server.host.root(async (ctx) => {
		const things = await ctx.get(Things, {});

		return (await makeWorkspace(things, Project, { workspace: pi, name: "Home", input, by }, ctx)).workspace;
	}, context);

	const world = { server, owner, folder, place };
	worlds.push(world);

	return world;
}

export function must<T>(value: T | null | undefined): T {
	if (value === null || value === undefined) {
		throw new Error("nothing there");
	}

	return value;
}

export const as = async <T>(w: World, who: PagePerson, work: (ctx: Client) => Promise<T>): Promise<T> =>
	(await w.server.client(who, context)).root(work, context);

export const draftIn = (w: World, change: Partial<Draft> = {}): Draft => ({
	place: w.place,
	name: "Release check",
	starts: [],
	zone: "UTC",
	prompt: "Check for a new release.",
	rounds: 1,
	level: "read",
	tools: [],
	bans: [],
	memory: false,
	...LIMITS,
	...UNUSED,
	...change,
});

/** The one thing of `kind` held at `workspace`, once it is there. */
export async function held<
	K extends
		| typeof Agent
		| typeof Check
		| typeof CommandLine
		| typeof RoamEvent
		| typeof Rules
		| typeof Schedule
		| typeof Steps,
>(kind: K, workspace: WorkspaceId, ctx: Client): Promise<Reference<K["contract"]>> {
	const { list } = await ctx.get(ThingsList, { workspace, kind: kind.name, from: "" });
	const [row] = (await until(list, ({ rows }) => rows.length > 0, within(kind.name, ctx))).rows;
	const thing = row === undefined ? undefined : idOf(kind, row);

	if (row === undefined || thing === undefined) {
		throw new Error(`no ${kind.name}`);
	}

	return ctx.get(kind.contract as K["contract"], { workspace: row.from ?? workspace, thing } as never);
}

/** `wait`, or what it shows when it takes too long. */
export async function soon<T>(wait: Promise<T>, shown: () => string): Promise<T> {
	let timer: NodeJS.Timeout | undefined;

	const late = new Promise<never>((_done, fail) => {
		timer = setTimeout(() => {
			fail(new Error(`Still waiting: ${shown()}`));
		}, 40_000);
	});

	try {
		return await Promise.race([wait, late]);
	} finally {
		clearTimeout(timer);
	}
}

/** Makes `draft` as a person does from the page. */
export const save = async (w: World, how: "keep" | "on" | "once", draft: Draft, who = w.owner): Promise<WorkspaceId> =>
	as(w, who, async (ctx) => (await ctx.get(Making, {})).save({ how, draft }, ctx));

/** What `work` does with the rules of `routine` as an Editor there. */
export const withRules = async <T>(
	w: World,
	routine: WorkspaceId,
	work: (rules: NonNullable<Awaited<ReturnType<typeof editable>>>, ctx: Client) => Promise<T>,
	who = w.owner,
): Promise<T> =>
	as(w, who, async (ctx) => {
		const rules = await editable(routine, ctx);

		if (rules === undefined) {
			throw new Error("may not edit");
		}

		return work(rules, ctx);
	});

const editable = async (routine: WorkspaceId, ctx: Client) => withTicks(await held(Rules, routine, ctx), "edit");

export const runNow = async (w: World, routine: WorkspaceId): Promise<unknown> =>
	withRules(w, routine, async (rules, ctx) => rules.runNow({}, ctx));

/** The runs, newest first, once they are as `test` says. */
export const runsWhen = async (
	w: World,
	routine: WorkspaceId,
	test: (runs: readonly Run[]) => boolean,
	who = w.owner,
): Promise<readonly Run[]> =>
	withRules(
		w,
		routine,
		async (rules, ctx) => {
			return structuredClone(await soon(until(rules.runs, test, ctx), () => JSON.stringify(rules.runs.value)));
		},
		who,
	);

/** The newest run once it ended. */
export async function runEnds(w: World, routine: WorkspaceId, count = 1): Promise<Run> {
	const runs = await runsWhen(w, routine, (all) => all.length >= count && all.every(({ endedAt }) => endedAt > 0));

	return must(runs[0]);
}

export const statusWhen = async (w: World, routine: WorkspaceId, test: (status: Status) => boolean): Promise<Status> =>
	withRules(w, routine, async (rules, ctx) =>
		structuredClone(await soon(until(rules.status, test, ctx), () => JSON.stringify(rules.status.value))),
	);

/** A session a person started in the place. */
export const chat = async (w: World, who = w.owner, shared = true): Promise<SessionId> =>
	w.server.host.root(async (ctx) => {
		const by = { kind: "person", person: who.person } as const;
		const at = { workspace: w.place, name: "Chat", input: { shared }, by };
		const session = sessionOf((await makeWorkspace(await ctx.get(Things, {}), SessionWorkspace, at, ctx)).workspace);
		const author = { kind: "plugin", plugin: "test" as never, name: "Test" } as const;
		await (await ctx.get(SessionControl, { session })).send({ text: "Hello.", author, requestId: "hello" }, ctx);

		return session;
	}, context);

/** What `session` holds, everything a model was told and said, once `text` is in it. */
export const talkWith = async (w: World, session: SessionId, text: string): Promise<string> =>
	as(w, w.owner, async (ctx) => {
		const { list } = await ctx.get(ThingsList, { workspace: session, kind: AgentKind.name, from: "" });
		const [row] = (await until(list, ({ rows }) => rows.length > 0, within("the agent", ctx))).rows;
		const thing = row === undefined ? undefined : idOf(AgentKind, row);

		if (thing === undefined) {
			throw new Error("no agent");
		}

		const agent = await ctx.get(AgentKind.contract, { workspace: session, thing });
		const conversation = await until(agent.main, (key) => key !== null, within("its conversation", ctx));

		if (conversation === null) {
			throw new Error("no conversation");
		}

		const feed = withTicks(await ctx.get(AgentConversation, { session, conversation }), "read");

		if (feed === undefined) {
			throw new Error("may not read");
		}

		const said = (view: unknown): string =>
			((view as ConversationView | null)?.entries ?? [])
				.map((entry) => `${entry.kind}: ${entry.kind === "pi.system" ? JSON.stringify(entry) : textOf(entry)}`)
				.join("\n");

		return said(
			await soon(
				until(feed.view, (view) => said(view).includes(text), ctx),
				() => `no "${text}" in ${said(feed.view.value)}`,
			),
		);
	});

function textOf(entry: EntryRecord): string {
	const content = entry.model?.[0]?.content ?? "";

	return typeof content === "string"
		? content
		: content.map((part) => (part.type === "text" ? part.text : "")).join("");
}

/** The request waiting in `who`'s Inbox. */
export const asked = async (w: World, who = w.owner): Promise<{ request: RequestId; input: unknown }> =>
	as(w, who, async (ctx) => {
		const inbox = await ctx.get(RequestInbox, {});
		const ends = Date.now() + 30_000;

		while (Date.now() < ends) {
			const [row] = (await inbox.actionablePage({ limit: 10 }, ctx)).rows;

			if (row !== undefined) {
				return { request: row.request, input: row.input };
			}

			await new Promise((done) => {
				setTimeout(done, 200);
			});
		}

		throw new Error("nothing asked");
	});

export const answer = async (w: World, request: RequestId, value: unknown, who = w.owner): Promise<unknown> =>
	as(w, who, async (ctx) => {
		const open = await ctx.get(Request, { request });

		return value === null
			? open.decline?.({}, ctx)
			: open.answer?.({ answer: value } as Parameters<NonNullable<typeof open.answer>>[0], ctx);
	});

export const dropFrom = async (w: World, workspace: WorkspaceId, who: PagePerson): Promise<unknown> =>
	as(w, w.owner, async (ctx) => {
		const share = withTicks(await ctx.get(Workspace, { workspace }), "share");

		return share?.setRole({ party: { kind: "person", person: who.person }, role: "none" }, ctx);
	});

/** Some minutes go by, and a routine that is on looks again. The test puts `Date.now` back. */
export async function later(minutes = 6): Promise<void> {
	// Its first look comes within a second or two.
	await new Promise((done) => {
		setTimeout(done, 4000);
	});

	const from = Date.now;
	Date.now = () => from() + minutes * 60_000;
}
