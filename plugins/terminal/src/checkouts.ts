// The folders a session's apps can open in, read with `git` and `repos` on the machine Pi works on.
import type { Context } from "@earendil-works/pi-roam/v1";
import type { ExecutionEnv } from "@earendil-works/pi-roam/v1/worker";
import type { Checkout, Checkouts, Place } from "../contract.ts";
import { loginOutput, outputOf } from "./shell.ts";

const WORKTREES_MAX = 30;

interface Worktree {
	readonly folder: string;
	readonly isBare: boolean;
}

/** Where a repo is, as `repos list --json` says it. */
interface Cloned {
	readonly path: string;
	readonly fullPath: string;
	/** The folder to work in; empty when a bare repo has none. */
	readonly worktree?: string;
}

/** What git knows of the repo around a folder; little outside of one. */
interface Repo {
	readonly root: string | undefined;
	/** `host/owner/repo`. */
	readonly identity: string | undefined;
	/** The repo's own name, or the folder's when it is in none. */
	readonly name: string;
	/** The repo's main folder is the first. */
	readonly worktrees: readonly Worktree[];
}

/** Everything `folder`'s session can open in: its repo's worktrees, and `repos` of its workstream. */
export async function checkoutsFrom(
	env: ExecutionEnv,
	folder: string,
	repos: readonly string[] | null,
	context: Context,
): Promise<Checkouts> {
	const [repo, cloned] = await Promise.all([
		repoAt(env, folder, context),
		repos === null || repos.length === 0 ? [] : clonedOn(env, folder, context),
	]);

	const { root, identity, worktrees } = repo;
	const more = worktrees.filter((worktree) => !worktree.isBare && worktree.folder !== root).slice(0, WORKTREES_MAX);
	const rest = (repos ?? []).filter((each) => identity === undefined || !sameRepo(each, identity));

	return {
		here: await checkoutIn(env, folder, repo, context),
		more: await Promise.all(more.map(async ({ folder: at }) => checkoutIn(env, at, { ...repo, root: at }, context))),
		repos: await Promise.all(
			rest.map(async (each) => {
				const at = folderIn(cloned, each);
				const checkout = at === undefined ? null : checkoutIn(env, at, await repoAt(env, at, context), context);

				return { repo: each, checkout: await checkout };
			}),
		),
		workstream: repos === null ? null : [...repos],
	};
}

/** What `folder` is called, without its changes: a page asks again and again, and git is slow to tell them in a big repo. */
export async function placeAt(env: ExecutionEnv, folder: string, context: Context): Promise<Place> {
	const [{ name }, branch = ""] = await Promise.all([
		repoAt(env, folder, context),
		git(env, folder, ["branch", "--show-current"], context),
	]);

	return { name, ...(branch.trim() !== "" && { branch: branch.trim() }) };
}

async function repoAt(env: ExecutionEnv, folder: string, context: Context): Promise<Repo> {
	const [root, identity, worktrees] = await Promise.all([
		git(env, folder, ["rev-parse", "--show-toplevel"], context),
		identityAt(env, folder, context),
		worktreesOf(env, folder, context),
	]);

	return { root: root?.trim(), identity, worktrees, name: lastOf(identity ?? worktrees[0]?.folder ?? folder) };
}

async function checkoutIn(
	env: ExecutionEnv,
	folder: string,
	{ root, name, worktrees }: Repo,
	context: Context,
): Promise<Checkout> {
	return {
		folder,
		name,
		usual: root !== undefined && root === worktrees[0]?.folder,
		...(await stateOf(env, folder, context)),
	};
}

/** Where `repo` is cloned on that machine. */
export async function folderOfRepo(
	env: ExecutionEnv,
	folder: string,
	repo: string,
	context: Context,
): Promise<string | undefined> {
	const own = await identityAt(env, folder, context);

	if (own !== undefined && sameRepo(own, repo)) {
		return folder;
	}

	return folderIn(await clonedOn(env, folder, context), repo);
}

function folderIn(cloned: readonly Cloned[], repo: string): string | undefined {
	const found = cloned.find(({ path }) => sameRepo(path, repo));

	return found === undefined || found.worktree === "" ? undefined : (found.worktree ?? found.fullPath);
}

async function clonedOn(env: ExecutionEnv, folder: string, context: Context): Promise<Cloned[]> {
	const out = await loginOutput(env, "repos list --json", folder, context);

	try {
		return JSON.parse(out ?? "[]") as Cloned[];
	} catch {
		return [];
	}
}

/** The repo that `folder` is a checkout of, as `host/owner/repo`. */
async function identityAt(env: ExecutionEnv, folder: string, context: Context): Promise<string | undefined> {
	const origin = await git(env, folder, ["remote", "get-url", "origin"], context);
	const match = /^(?:[a-z+]+:\/\/)?(?:[^@/]+@)?([^/:]+)(?::\d+)?[/:](.+?)(?:\.git)?\/?$/.exec(origin?.trim() ?? "");

	return match === null ? undefined : `${match[1] ?? ""}/${match[2] ?? ""}`;
}

async function stateOf(
	env: ExecutionEnv,
	folder: string,
	context: Context,
): Promise<Pick<Checkout, "branch" | "changed">> {
	const [first = "", ...files] = ((await git(env, folder, ["status", "--porcelain", "--branch"], context)) ?? "")
		.split("\n")
		.filter((line) => line !== "");

	const branch = /^## (?:No commits yet on )?(.+?)(?:\.\.\.\S+.*)?$/.exec(first)?.[1];

	return { changed: files.length, ...(branch !== undefined && !branch.startsWith("HEAD (") && { branch }) };
}

async function worktreesOf(env: ExecutionEnv, folder: string, context: Context): Promise<Worktree[]> {
	const out = await git(env, folder, ["worktree", "list", "--porcelain"], context);

	return (out ?? "")
		.split("\n\n")
		.map((block) => new Map(block.split("\n").map((line) => [line.split(" ", 1)[0], line.replace(/^\S+ ?/, "")])))
		.flatMap((said) => {
			const at = said.get("worktree");

			return at === undefined || said.has("prunable") ? [] : [{ folder: at, isBare: said.has("bare") }];
		});
}

async function git(
	env: ExecutionEnv,
	folder: string,
	args: readonly string[],
	context: Context,
): Promise<string | undefined> {
	return outputOf(env, ["git", ...args], folder, context);
}

function sameRepo(a: string, b: string): boolean {
	return a.toLowerCase() === b.toLowerCase();
}

function lastOf(path: string): string {
	return path.split(/[/\\]/).findLast((part) => part !== "") ?? path;
}
