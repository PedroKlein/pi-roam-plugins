// A whole Pi Roam with real session workers, a scripted model, a repository on This device and a real Docker.
import { execFileSync } from "node:child_process";
import { mkdir, mkdtemp, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import {
	type Ctx,
	BACKGROUND_CONTEXT as context,
	editor,
	idOf,
	type PiRoamPrincipal,
	type SessionId,
	sessionOf,
	ThingsList,
	until as untilValue,
	uuidv7,
	Workspace,
	type WorkspaceId,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import { Project } from "@earendil-works/pi-roam/v1/coding";
import type { MachineId } from "@earendil-works/pi-roam/v1/environments";
import { makeThing, makeWorkspace, Things } from "@earendil-works/pi-roam/v1/server";
import { machineAnswer, machineAvailable } from "@earendil-works/pi-roam/v1/server/environments";
import {
	AgentConversation,
	AgentKind,
	SessionDefaultsKind,
	SessionWorkspace,
} from "@earendil-works/pi-roam/v1/sessions";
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
import { SessionContainers } from "../contract.server.ts";
import { Box, FIRST_MAKING, type Making, Sandbox, type SandboxId } from "../contract.ts";
import { Boxes } from "../src/kept.ts";
import { thisDevice } from "../src/this-device.ts";

export const PLUGINS = [
	fileURLToPath(new URL("../", import.meta.url)),
	fileURLToPath(new URL("../../../testing/container-parts/", import.meta.url)),
	TEST_MODEL_PROVIDER,
];

/** Small, with a shell and git. */
export const IMAGE = "alpine/git:latest";

type Client = Ctx<PiRoamPrincipal>;

export interface World {
	server: TestServer;
	readonly owner: PagePerson;
	/** The repository on This device. */
	readonly code: string;
	readonly place: WorkspaceId;
	readonly pi: WorkspaceId;
	readonly sandbox: SandboxId;
}

export const docker = (...args: readonly string[]): string =>
	execFileSync("docker", args, { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();

const hasImage = (): boolean => {
	try {
		return docker("image", "inspect", "--format", "ok", IMAGE) === "ok";
	} catch {
		return false;
	}
};

export const skip = hasImage() ? false : `needs Docker with the image ${IMAGE}`;

export const git = (folder: string, ...args: readonly string[]): string =>
	execFileSync("git", args, { cwd: folder, encoding: "utf8" }).trim();

/** One step of the agent: a command. */
export const runs = (command: string): string => callAnswer("bash", { command });

/** A project on a repository with one commit and changes that aren't committed, whose agents say `script`. */
export async function newWorld(script: readonly string[], change: Partial<Making> = {}): Promise<World> {
	const server = await testServer({ plugins: PLUGINS, bases: "installed" }, context);

	return worldOn(server, await machineOwner(server, context), script, change);
}

/** The same on a server that a page test opened. */
export async function worldOn(
	server: TestServer,
	owner: PagePerson,
	script: readonly string[],
	change: Partial<Making> = {},
): Promise<World> {
	const folder = await realpath(await mkdtemp(join(tmpdir(), "sandboxes-")));
	const code = join(folder, "webshop");
	await mkdir(join(code, "src"), { recursive: true });
	git(code, "init", "-q", "-b", "main");
	git(code, "config", "user.name", "Ana");
	git(code, "config", "user.email", "ana@example.com");
	await writeFile(join(code, "src/basket.ts"), "export const total = 1;\n");
	await writeFile(join(code, ".gitignore"), ".env.test\n");
	git(code, "add", ".");
	git(code, "commit", "-qm", "First");
	await writeFile(join(code, "notes.txt"), "not committed\n");
	await writeFile(join(code, ".env.test"), "KEY=test\n");

	const by = { kind: "person", person: owner.person } as const;
	const pi = await server.host.root(async (ctx) => (await ctx.get(Things, {})).pi({}, ctx), context);
	const provider = await testModelProvider(server, { workspace: pi, by: owner, script }, context);

	const input = {
		folder: ids.folder(code),
		model: { provider, model: ids.model("faux-1"), thinking: "off" as const },
	};

	const making = { ...FIRST_MAKING, image: IMAGE, cpus: 1, memoryGb: 0.5, ...change };

	return server.host.root(async (ctx) => {
		const things = await ctx.get(Things, {});

		const place = (await makeWorkspace(things, Project, { workspace: pi, name: "Webshop", input, by }, ctx))
			.workspace;

		const own = { workspace: pi, name: "Small sandbox", input: making, by };

		return { server, owner, code, place, pi, sandbox: (await makeThing(things, Sandbox, own, ctx)).thing };
	}, context);
}

export async function restart(w: World): Promise<void> {
	w.server = await w.server.restart(context);
}

/** Closes it, and removes the containers and files of its sessions. */
export async function endWorld(
	w: World,
	close: () => Promise<void> = async () => w.server.close(context),
): Promise<void> {
	const { code, pi } = w;
	await close();
	const label = `label=pi-sandboxes.pi=${pi}`;
	const containers = docker("ps", "--all", "--quiet", "--filter", label);

	if (containers !== "") {
		docker("rm", "--force", "--volumes", ...containers.split("\n"));
	}

	const volumes = docker("volume", "ls", "--quiet", "--filter", label);

	if (volumes !== "") {
		docker("volume", "rm", "--force", ...volumes.split("\n"));
	}

	await rm(join(code, ".."), { recursive: true, force: true });
}

/** A session the owner starts where new ones of the place start, after that place's Session defaults changed to it. */
export const startByDefault = async (w: World): Promise<SessionId> => {
	const by = { kind: "person", person: w.owner.person } as const;

	await as(w, async (ctx) => {
		const { list } = await ctx.get(ThingsList, { workspace: w.place, kind: SessionDefaultsKind.name, from: "" });
		const { rows } = await untilValue(list, (now) => now.rows.some(({ from }) => from === null), ctx);
		const thing = must(idOf(SessionDefaultsKind, must(rows.find(({ from }) => from === null))));
		const defaults = await ctx.get(SessionDefaultsKind.contract, { workspace: w.place, thing });
		const folder = { machine: w.sandbox as string as MachineId, folder: ids.folder(w.code) };
		await must(withTicks(defaults, "edit")).setFields({ location: { kind: "folder", location: folder } }, ctx);
	});

	return w.server.host.root(async (ctx) => {
		const at = { workspace: w.place, name: "By default", input: {}, by };

		return sessionOf((await makeWorkspace(await ctx.get(Things, {}), SessionWorkspace, at, ctx)).workspace);
	}, context);
};

/** A session `w.owner` starts in `folder` at the sandbox, or in a new one. */
export const startAt = async (
	w: World,
	folder: string | undefined,
	name = "Round the basket total",
): Promise<SessionId> =>
	w.server.host.root(async (ctx) => {
		const machine = w.sandbox as string as MachineId;

		const location =
			folder === undefined
				? ({ kind: "scratch", machine } as const)
				: ({ kind: "folder", location: { machine, folder: ids.folder(folder) } } as const);

		const by = { kind: "person", person: w.owner.person } as const;
		const at = { workspace: w.place, name, input: { location }, by };

		return sessionOf((await makeWorkspace(await ctx.get(Things, {}), SessionWorkspace, at, ctx)).workspace);
	}, context);

export const as = async <T>(w: World, work: (ctx: Client) => Promise<T>): Promise<T> =>
	(await w.server.client(w.owner, context)).root(work, context);

const agentOf = async (session: SessionId, ctx: Client) => {
	const { list } = await ctx.get(ThingsList, { workspace: session, kind: AgentKind.name, from: "" });
	const [row] = (await untilValue(list, ({ rows }) => rows.length > 0, within("the agent", ctx))).rows;

	return ctx.get(AgentKind.contract, { workspace: session, thing: must(row && idOf(AgentKind, row)) });
};

const feedOf = async (session: SessionId, ctx: Client) => {
	const { main } = await agentOf(session, ctx);
	const conversation = must(await untilValue(main, (key) => key !== null, within("the conversation", ctx)));

	return ctx.get(AgentConversation, { session, conversation });
};

/** The owner writes `text` in `session`. */
export const say = async (w: World, session: SessionId, text: string): Promise<unknown> =>
	as(w, async (ctx) =>
		must(withTicks(await feedOf(session, ctx), "send")).submit(
			{ parts: [text], whenBusy: "steer", requestId: uuidv7() },
			ctx,
		),
	);

/** What `session` holds, once `text` is in it. */
export const talkWith = async (w: World, session: SessionId, text: string): Promise<string> =>
	as(w, async (ctx) => {
		const { view } = must(withTicks(await feedOf(session, ctx), "read"));

		const said = (shown: unknown): string =>
			((shown as ConversationView | null)?.entries ?? [])
				.map(
					(entry) => `${entry.kind}: ${entry.kind === "pi.system" ? JSON.stringify(entry.model) : textOf(entry)}`,
				)
				.join("\n");

		return said(
			await soon(
				untilValue(view, (shown) => said(shown).includes(text), ctx),
				() => said(view.value),
			),
		);
	});

type Held = NonNullable<ReturnType<typeof bringing>>;
const bringing = (box: Awaited<ReturnType<typeof boxOf>>) => withTicks(box, "bring");

const boxOf = async (session: SessionId, ctx: Client) => {
	const workspace = session as string as WorkspaceId;
	const { list } = await ctx.get(ThingsList, { workspace, kind: Box.name, from: "" });
	const [row] = (await untilValue(list, ({ rows }) => rows.length > 0, within("the box", ctx))).rows;

	return ctx.get(Box.contract, { workspace, thing: must(row && idOf(Box, row)) });
};

/** What the owner does with the session's box from its page. */
export const withBox = async <T>(
	w: World,
	session: SessionId,
	work: (box: Held, ctx: Client) => Promise<T>,
): Promise<T> => as(w, async (ctx) => work(must(bringing(await boxOf(session, ctx))), ctx));

/** Another person who may work in the place; what they do is done with the answer. */
export const withEditor = async (w: World): Promise<World> => ({
	...w,
	owner: await person(w.server, { name: "Ben", in: [w.place], role: editor }, context),
});

/** This device goes from the place: "Disable here". */
export const disableDevice = async (w: World): Promise<unknown> =>
	as(w, async (ctx) =>
		must(withTicks(await ctx.get(Workspace, { workspace: w.place }), "hide")).hideThing(
			{ thing: await w.server.host.root(thisDevice, context), shown: false },
			ctx,
		),
	);

/** What the server does by itself once a minute, as if it were `minutes` later. */
export const later = async (w: World, minutes: number): Promise<unknown> =>
	w.server.host.root(
		async (ctx) => (await ctx.get(Boxes, {})).tend({ at: Date.now() + minutes * 60_000 }, ctx),
		context,
	);

/** Another plugin asks for every part to be updated now. */
export const updateNow = async (w: World, session: SessionId): Promise<unknown> =>
	w.server.host.root(async (ctx) => (await ctx.get(SessionContainers, {})).update({ session }, ctx), context);

export const removeSession = async (w: World, session: SessionId): Promise<unknown> =>
	w.server.host.root(async (ctx) => {
		const place = withTicks(await ctx.get(Workspace, { workspace: w.place }), "move");

		return place?.removeWorkspace({ workspace: session as string as WorkspaceId }, ctx);
	}, context);

export const containersOf = (session: SessionId): string =>
	docker("ps", "--all", "--quiet", "--filter", `label=pi-sandboxes.session=${session}`);

export const volumesOf = (session: SessionId): number =>
	docker("volume", "ls", "--quiet", "--filter", `name=${session}`).split("\n").filter(Boolean).length;

/** Those without a name, which the image of these tests asks for. */
export const unnamedVolumes = (): number =>
	docker("volume", "ls", "--quiet")
		.split("\n")
		.filter((name) => /^[0-9a-f]{64}$/u.test(name)).length;

/** Whether the session's agents may work on This device, or in its box. */
export const agentMay = async (w: World, session: SessionId, where: "device" | "box"): Promise<boolean> =>
	w.server.host.root(async (ctx) => {
		const workspace = session as string as WorkspaceId;
		const { list } = await ctx.get(ThingsList, { workspace, kind: Box.name, from: "" });
		const box = (await untilValue(list, ({ rows }) => rows.length > 0, ctx)).rows[0]?.thing;
		const thing = where === "box" ? must(box) : await thisDevice(ctx);
		const caller = { kind: "agent", session } as const;

		return machineAvailable(caller, await machineAnswer(await ctx.get(Things, {}), workspace, thing, caller, ctx));
	}, context);

export async function until(isSo: () => boolean): Promise<void> {
	const ends = Date.now() + 30_000;

	while (!isSo()) {
		if (Date.now() > ends) {
			throw new Error("It never came");
		}

		await setTimeout(200);
	}
}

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
async function soon<T>(wait: Promise<T>, shown: () => string): Promise<T> {
	let timer: NodeJS.Timeout | undefined;

	const late = new Promise<never>((_done, fail) => {
		timer = globalThis.setTimeout(() => {
			fail(new Error(`Still waiting: ${shown()}`));
		}, 60_000);
	});

	try {
		return await Promise.race([wait, late]);
	} finally {
		clearTimeout(timer);
	}
}
