// A whole Pi Roam with real sessions in real worktrees, a scripted model, and a `gh` that says what a test wants.
import { execFileSync } from "node:child_process";
import { mkdir, mkdtemp, readFile, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
	type Ctx,
	BACKGROUND_CONTEXT as context,
	idOf,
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
import { type MachineId, ThisDevice } from "@earendil-works/pi-roam/v1/environments";
import { makeWorkspace, Things } from "@earendil-works/pi-roam/v1/server";
import { AgentConversation, AgentKind, SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import {
	callAnswer,
	ids,
	owner as machineOwner,
	type OpenedPage,
	openPage,
	type PagePerson,
	TEST_MODEL_PROVIDER,
	type TestServer,
	testModelProvider,
	testServer,
	type Viewport,
	within,
} from "@earendil-works/pi-roam/v1/testing";
import { type Pull, PullRequests } from "../contract.ts";

const PLUGINS = [fileURLToPath(new URL("../", import.meta.url)), TEST_MODEL_PROVIDER];

const GH = `#!/bin/sh
cd "$(dirname "$0")"
echo "$@" >> asked
case "$1 $2" in
	"auth status") printf 'github.com\\n  Logged in\\n' ;;
	"pr create") cat created ;;
	*) [ -f broken ] && { cat broken >&2; exit 1; }; cat pulls ;;
esac
`;

type Client = Ctx<PiRoamPrincipal>;

export interface World {
	readonly server: TestServer;
	readonly page: OpenedPage | undefined;
	readonly owner: PagePerson;
	readonly pi: WorkspaceId;
	readonly place: WorkspaceId;
	readonly folder: string;
	/** The clone that every worktree belongs to. */
	readonly repo: string;
	readonly bin: string;
	readonly close: () => Promise<void>;
}

export const git = (folder: string, ...args: readonly string[]): string =>
	execFileSync("git", ["-C", folder, "-c", "user.name=Ada", "-c", "user.email=ada@example.com", ...args], {
		encoding: "utf8",
	}).trim();

export async function newWorld(viewport?: Viewport): Promise<World> {
	const page = viewport && (await openPage({ plugins: PLUGINS, as: machineOwner, viewport }, context));
	const server = page?.server ?? (await testServer({ plugins: PLUGINS, bases: "installed" }, context));

	const world = await worldOn(server, page?.as ?? (await machineOwner(server, context)), page);

	return {
		...world,
		close: async () => {
			await (page ?? server).close(context);
			await world.close();
		},
	};
}

/** The world on a server that runs already, which stays open when it closes. */
export async function worldOn(server: TestServer, owner: PagePerson, page: OpenedPage | undefined): Promise<World> {
	const folder = await realpath(await mkdtemp(join(tmpdir(), "pulls-")));
	const bin = join(folder, "bin");
	const repo = join(folder, "shop");
	await mkdir(bin);
	await mkdir(repo);
	await writeFile(join(bin, "gh"), GH, { mode: 0o755 });
	const path = process.env["PATH"];
	process.env["PATH"] = `${bin}${delimiter}${path ?? ""}`;

	git(repo, "init", "--quiet", "--initial-branch=main");
	git(repo, "commit", "--quiet", "--allow-empty", "--message=First");
	git(repo, "remote", "add", "origin", "git@github.com:acme/shop.git");

	const by = { kind: "person", person: owner.person } as const;

	const [pi, place] = await server.host.root(async (ctx) => {
		const things = await ctx.get(Things, {});
		const root = await things.pi({}, ctx);
		const input = { folder: ids.folder(repo) };

		return [
			root,
			(await makeWorkspace(things, Project, { workspace: root, name: "Shop", input, by }, ctx)).workspace,
		];
	}, context);

	const world: World = {
		server,
		page,
		owner,
		pi,
		place,
		folder,
		repo,
		bin,
		close: async () => {
			process.env["PATH"] = path;
			await rm(folder, { recursive: true, force: true });
		},
	};

	await onGitHub(world);

	return world;
}

export interface Work {
	readonly session: SessionId;
	readonly folder: string;
	readonly branch: string;
	readonly head: string;
}

/** A session in a worktree of its own, with a commit on `branch`, that says `script`. */
export async function work(w: World, name: string, branch: string, script = ["Done."]): Promise<Work> {
	const folder = join(w.folder, branch);
	git(w.repo, "worktree", "add", "--quiet", "-b", branch, folder);
	await writeFile(join(folder, "change.txt"), branch);
	git(folder, "add", ".");
	git(folder, "commit", "--quiet", `--message=${name}`);

	return { session: await sessionIn(w, name, folder, script), folder, branch, head: git(folder, "rev-parse", "HEAD") };
}

export async function sessionIn(w: World, name: string, folder: string, script = ["Done."]): Promise<SessionId> {
	const provider = await testModelProvider(w.server, { workspace: w.pi, by: w.owner, script }, context);

	return w.server.host.root(async (ctx) => {
		const things = await ctx.get(Things, {});
		const { list } = await ctx.get(ThingsList, { workspace: w.place, kind: ThisDevice.name, from: "" });
		const [device] = (await until(list, ({ rows }) => rows.length > 0, within("This device", ctx))).rows;

		const input = {
			model: { provider, model: ids.model("faux-1"), thinking: "off" },
			location: {
				kind: "folder",
				location: { machine: must(device).thing as MachineId, folder: ids.folder(folder) },
			},
		} as const;

		const by = { kind: "person", person: w.owner.person } as const;

		return sessionOf(
			(await makeWorkspace(things, SessionWorkspace, { workspace: w.place, name, input, by }, ctx)).workspace,
		);
	}, context);
}

/** An answer of the model that runs `command`. */
export const runs = (command: string): string => callAnswer("bash", { command });

/** A pull request as GitHub's API tells it. */
export const pull = (number: number, { branch, head }: Pick<Work, "branch" | "head">, change: object = {}): object => ({
	url: urlOf(number),
	number,
	title: `Change ${String(number)}`,
	isDraft: false,
	headRefName: branch,
	headRefOid: head,
	baseRefName: "main",
	mergedAt: null,
	mergeable: "MERGEABLE",
	mergeStateStatus: "CLEAN",
	reviewDecision: null,
	repository: { nameWithOwner: "acme/shop", viewerDefaultMergeMethod: "SQUASH" },
	latestReviews: { nodes: [] },
	reviewThreads: { nodes: [] },
	commits: { nodes: [{ commit: { statusCheckRollup: null } }] },
	...change,
});

export const urlOf = (number: number): string => `https://github.com/acme/shop/pull/${String(number)}`;

export const MERGED = { mergedAt: "2026-12-30T09:00:00Z", mergeable: "UNKNOWN", mergeStateStatus: "UNKNOWN" };

/** Its checks, by how each ended, `""` for one that still runs; `about` is what a failed one says. */
export const checks = (
	ends: Readonly<Record<string, string>>,
	about: Readonly<Record<string, string>> = {},
): object => ({
	mergeStateStatus: "UNSTABLE",
	commits: {
		nodes: [
			{
				commit: {
					statusCheckRollup: {
						contexts: {
							nodes: Object.entries(ends).map(([name, conclusion]) => ({
								__typename: "CheckRun",
								name,
								status: conclusion === "" ? "IN_PROGRESS" : "COMPLETED",
								conclusion: conclusion === "" ? null : conclusion,
								detailsUrl: `https://github.com/acme/shop/actions/runs/7/job/${name}`,
								title: conclusion === "FAILURE" ? (about[name] ?? `${name} says no`) : null,
							})),
						},
					},
				},
			},
		],
	},
});

/** What GitHub says from now on. */
export async function onGitHub(w: World, ...pulls: readonly object[]): Promise<void> {
	const isMerged = (each: object) => (each as { mergedAt: string | null }).mergedAt !== null;
	const open = { nodes: pulls.filter((each) => !isMerged(each)) };

	await writeFile(
		join(w.bin, "pulls"),
		JSON.stringify({ data: { viewer: { open, merged: { nodes: pulls.filter(isMerged) } } } }),
	);
}

/** The commands `gh` was given. */
export const askedOf = async (w: World): Promise<string> => readFile(join(w.bin, "asked"), "utf8");

export const as = async <T>(w: World, who: PagePerson, act: (ctx: Client) => Promise<T>): Promise<T> =>
	(await w.server.client(who, context)).root(act, context);

/** What the owner does on the page of pull requests. */
export const onPage = async <T>(
	w: World,
	act: (pulls: Awaited<ReturnType<typeof pullsIn>>, ctx: Client) => Promise<T>,
	who = w.owner,
): Promise<T> => as(w, who, async (ctx) => act(await pullsIn(ctx), ctx));

const pullsIn = async (ctx: Client) => ctx.get(PullRequests, {});

/** Looks, and answers what the page then shows. */
export const look = async (w: World): Promise<readonly Pull[]> =>
	onPage(w, async (page, ctx) => {
		await page.look({ find: true }, ctx);

		return page.now.value.pulls;
	});

export const pullWhen = async (w: World, number: number, holds: (pull: Pull) => boolean): Promise<Pull> =>
	onPage(w, async ({ now }, ctx) => {
		const find = ({ pulls }: typeof now.value) => pulls.find((each) => each.number === number && holds(each));

		return must(
			find(await until(now, (value) => find(value) !== undefined, within(`pull request ${String(number)}`, ctx))),
		);
	});

const conversationOf = async (session: SessionId, ctx: Client) => {
	const { list } = await ctx.get(ThingsList, { workspace: session, kind: AgentKind.name, from: "" });
	const [row] = (await until(list, ({ rows }) => rows.length > 0, within("the agent", ctx))).rows;
	const agent = await ctx.get(AgentKind.contract, { workspace: session, thing: must(row && idOf(AgentKind, row)) });
	const conversation = must(await until(agent.main, (key) => key !== null, within("the conversation", ctx)));

	return ctx.get(AgentConversation, { session, conversation });
};

export const say = async (w: World, session: SessionId, text: string): Promise<unknown> =>
	as(w, w.owner, async (ctx) =>
		must(withTicks(await conversationOf(session, ctx), "send")).submit(
			{ parts: [text], whenBusy: "steer", requestId: uuidv7() },
			ctx,
		),
	);

/** All that was said in `session`, once `holds` is true of it. */
export const talkWhen = async (w: World, session: SessionId, holds: (said: string) => boolean): Promise<string> =>
	as(w, w.owner, async (ctx) => {
		const { view } = must(withTicks(await conversationOf(session, ctx), "read"));

		return JSON.stringify(await until(view, (shown) => holds(JSON.stringify(shown)), within("the talk", ctx)));
	});

export const openSessionsIn = async (w: World): Promise<readonly string[]> =>
	as(w, w.owner, async (ctx) => {
		const { children } = await ctx.get(Workspace, { workspace: w.place });

		return (await until(children, () => true, ctx)).rows.map(({ name }) => name).toSorted();
	});

export function must<T>(value: T | null | undefined): T {
	if (value === null || value === undefined) {
		throw new Error("nothing there");
	}

	return value;
}
