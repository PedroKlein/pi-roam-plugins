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

/** Everything `folder`'s session can open in: its repo's worktrees, and `repos` of its workstream. */
export async function checkoutsFrom(
	env: ExecutionEnv,
	folder: string,
	repos: readonly string[] | null,
	context: Context,
): Promise<Checkouts> {
	const [here, worktrees, own, cloned] = await Promise.all([
		checkoutAt(env, folder, context),
		worktreesOf(env, folder, context),
		identityAt(env, folder, context),
		repos === null || repos.length === 0 ? [] : clonedOn(env, folder, context),
	]);

	const root = await rootOf(env, folder, context);
	const others = worktrees.filter((worktree) => !worktree.isBare && worktree.folder !== root);
	const name = here.name;

	const more = await Promise.all(
		others.slice(0, WORKTREES_MAX).map(async (worktree) => ({
			...(await stateOf(env, worktree.folder, context)),
			folder: worktree.folder,
			name,
			usual: worktree === worktrees[0],
		})),
	);

	const rest = (repos ?? []).filter((repo) => own === undefined || !sameRepo(repo, own));

	return {
		here,
		more: more.toSorted((a, b) => Number(b.usual) - Number(a.usual)),
		repos: await Promise.all(
			rest.map(async (repo) => {
				const at = folderIn(cloned, repo);

				return { repo, checkout: at === undefined ? null : await checkoutAt(env, at, context) };
			}),
		),
		workstream: repos === null ? null : [...repos],
	};
}

/** What `folder` is called, without its changes: a page asks again and again, and git is slow to tell them in a big repo. */
export async function placeAt(env: ExecutionEnv, folder: string, context: Context): Promise<Place> {
	const [identity, worktrees, branch = ""] = await Promise.all([
		identityAt(env, folder, context),
		worktreesOf(env, folder, context),
		git(env, folder, ["branch", "--show-current"], context),
	]);

	return {
		name: lastOf(identity ?? worktrees[0]?.folder ?? folder),
		...(branch.trim() !== "" && { branch: branch.trim() }),
	};
}

/** What `folder` is a checkout of; the folder itself when it is in no repo. */
async function checkoutAt(env: ExecutionEnv, folder: string, context: Context): Promise<Checkout> {
	const root = await rootOf(env, folder, context);

	if (root === undefined) {
		return { folder, name: lastOf(folder), changed: 0, usual: false };
	}

	const [identity, state, worktrees] = await Promise.all([
		identityAt(env, folder, context),
		stateOf(env, folder, context),
		worktreesOf(env, folder, context),
	]);

	return {
		folder,
		name: lastOf(identity ?? worktrees[0]?.folder ?? root),
		usual: worktrees[0]?.folder === root,
		...state,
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

async function rootOf(env: ExecutionEnv, folder: string, context: Context): Promise<string | undefined> {
	return (await git(env, folder, ["rev-parse", "--show-toplevel"], context))?.trim();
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
