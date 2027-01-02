// The folder a merged pull request leaves behind: whether anything in it would be lost, and its removal.
import { execFile } from "node:child_process";
import { dirname } from "node:path";
import type { Leftover } from "../contract.ts";

/** A linked worktree, and the repo it belongs to. */
export interface Worktree {
	readonly folder: string;
	readonly repo: string;
	readonly branch: string;
}

/** The linked worktree that `folder` is in; nothing for a clone of its own, which stays. */
export async function worktreeOf(folder: string): Promise<Worktree | undefined> {
	const [top, own, common, branch] = await Promise.all([
		git(folder, "rev-parse", "--show-toplevel"),
		git(folder, "rev-parse", "--path-format=absolute", "--git-dir"),
		git(folder, "rev-parse", "--path-format=absolute", "--git-common-dir"),
		git(folder, "branch", "--show-current"),
	]);

	return top === undefined || common === undefined || own === common
		? undefined
		: { folder: top, repo: dirname(common), branch: branch ?? "" };
}

/** What only this worktree has: changes nobody committed, or commits that `head` doesn't hold. */
export async function keepsIn(
	{ folder }: Worktree,
	{ head, number }: { readonly head: string; readonly number: number },
): Promise<Leftover["keeps"]> {
	if ((await git(folder, "status", "--porcelain")) !== "") {
		return "changes";
	}

	// GitHub's own "Update branch" makes a commit that this clone hasn't seen.
	if ((await git(folder, "cat-file", "-e", `${head}^{commit}`)) === undefined) {
		await git(folder, "fetch", "--quiet", "origin", `pull/${String(number)}/head`);
	}

	return (await git(folder, "rev-list", "--count", "HEAD", "--not", head)) === "0" ? "none" : "commits";
}

/** Removes it without force: git refuses when something came up in the meantime. */
export async function remove({ folder, repo, branch }: Worktree, head: string): Promise<void> {
	if ((await git(repo, "worktree", "remove", folder)) === undefined) {
		throw new Error(`git didn't remove ${folder}`);
	}

	if (branch !== "" && (await git(repo, "rev-list", "--count", branch, "--not", head)) === "0") {
		await git(repo, "branch", "-D", branch);
	}
}

/** The branch checked out in `folder`, and the repo it is pushed to, as in `host/owner/name`. */
export async function checkedOut(folder: string): Promise<string | undefined> {
	const [branch, origin] = await Promise.all([
		git(folder, "branch", "--show-current"),
		git(folder, "remote", "get-url", "origin"),
	]);

	const [, host, path] = /^(?:\w+:\/\/)?(?:[^@/]+@)?([^:/]+)(?::\d+)?[:/](.+?)(?:\.git)?\/?$/.exec(origin ?? "") ?? [];

	return branch === undefined || branch === "" || host === undefined || path === undefined
		? undefined
		: `${host}/${path}:${branch}`.toLowerCase();
}

/** What git answers; `undefined` when it fails. */
const git = async (folder: string, ...args: readonly string[]): Promise<string | undefined> =>
	new Promise((resolve) => {
		execFile("git", ["-C", folder, ...args], { timeout: 30_000 }, (error, stdout) => {
			resolve(error === null ? stdout.trim() : undefined);
		});
	});
