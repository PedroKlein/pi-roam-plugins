// A git worktree for a session of its own, made beside the folder a branch works in.
import type { Context } from "@earendil-works/pi-roam/v1";
import type { ExecutionEnv } from "@earendil-works/pi-roam/v1/worker";

const TRIES_MAX = 20;

/** The top folder of the repository `folder` is in, and the way from it down to `folder`; `undefined` in none. */
async function repositoryAt(
	env: ExecutionEnv,
	folder: string,
	context: Context,
): Promise<{ readonly top: string; readonly below: string } | undefined> {
	const { ok, out } = await git(env, folder, ["rev-parse", "--show-toplevel", "--show-prefix"], context);
	const [top = "", below = ""] = out.split("\n");

	return ok && top !== "" ? { top, below: below.replace(/\/$/u, "") } : undefined;
}

export async function inRepository(env: ExecutionEnv, folder: string, context: Context): Promise<boolean> {
	return (await repositoryAt(env, folder, context)) !== undefined;
}

/**
 * Adds a worktree of the repository of `folder`, on a new branch called after `name`, with a number if that is
 * taken; answers its folder.
 */
export async function addWorktree(
	env: ExecutionEnv,
	folder: string,
	name: string,
	context: Context,
): Promise<{ readonly folder: string } | { readonly error: string }> {
	const repository = await repositoryAt(env, folder, context);

	if (repository === undefined) {
		return { error: `${folder} is in no git repository` };
	}

	const { top, below } = repository;
	const wanted = branchName(name);

	// The worktrees of a bare clone lie side by side in one folder, each called after its branch.
	const { out: bare } = await git(
		env,
		top,
		["config", "--file", await commonConfig(env, top, context), "core.bare"],
		context,
	);

	const beside = bare.trim() === "true" ? `${top.slice(0, top.lastIndexOf("/"))}/` : `${top}-`;

	for (let nth = 1; ; nth++) {
		const branch = nth === 1 ? wanted : `${wanted}-${String(nth)}`;
		const worktree = `${beside}${branch}`;
		const { ok, out } = await git(env, top, ["worktree", "add", "-b", branch, worktree, "HEAD"], context);

		if (ok) {
			return { folder: below === "" ? worktree : `${worktree}/${below}` };
		}

		if (nth === TRIES_MAX || !out.includes("already exists")) {
			return { error: out.trim() };
		}
	}
}

/** Removes the worktree `folder` is in and its branch, seen from `from`; answers git's error, if any. */
export async function removeWorktree(
	env: ExecutionEnv,
	from: string,
	folder: string,
	context: Context,
): Promise<string | undefined> {
	const repository = await repositoryAt(env, folder, context);

	if (repository === undefined) {
		return `${folder} is in no git repository`;
	}

	const branch = (await git(env, folder, ["branch", "--show-current"], context)).out.trim();
	const removed = await git(env, from, ["worktree", "remove", repository.top], context);

	if (!removed.ok) {
		return removed.out.trim();
	}

	const { ok, out } = await git(env, from, ["branch", "-d", branch], context);

	return ok ? undefined : out.trim();
}

async function commonConfig(env: ExecutionEnv, top: string, context: Context): Promise<string> {
	const { out } = await git(env, top, ["rev-parse", "--path-format=absolute", "--git-common-dir"], context);

	return `${out.trim()}/config`;
}

function branchName(name: string): string {
	const plain = name
		.normalize("NFKD")
		.toLowerCase()
		.replace(/\p{M}+/gu, "")
		.replace(/[^a-z0-9]+/gu, "-")
		.slice(0, 40)
		.replace(/^-+|-+$/gu, "");

	return plain === "" ? "branch" : plain;
}

async function git(
	env: ExecutionEnv,
	folder: string,
	args: readonly string[],
	context: Context,
): Promise<{ readonly ok: boolean; readonly out: string }> {
	let out = "";

	const result = await env.exec(
		["git", ...args],
		{
			cwd: folder,
			timeout: 60,
			onOutput: (text) => {
				out += text;
			},
		},
		context,
	);

	return { ok: result.ok && result.value.exitCode === 0, out: result.ok ? out : result.error.message };
}
