// What git says of the folder a conversation works in: its repo, and what its files hold now. Worker code only.
import type { chord, ExecutionEnv } from "@earendil-works/pi-roam/v1/worker";

type Context = Parameters<typeof chord>[1];

const GIT_SECONDS = 30;
const ORIGIN = /^(?:https?:\/\/(?:[^@/\s]+@)?|ssh:\/\/git@|git@)([^/:\s]+)(?::\d+)?[/:](\S+?)(?:\.git)?\/?$/;

export interface Repo {
	/** `host/owner/repo` from its origin, else its folder's name. */
	readonly name: string;
	readonly root: string;
}

export async function repoAt(env: ExecutionEnv, folder: string, context: Context): Promise<Repo> {
	const [top, origin] = await Promise.all([
		git(env, folder, ["rev-parse", "--show-toplevel"], context),
		git(env, folder, ["remote", "get-url", "origin"], context),
	]);

	const root = top ?? folder;
	const [, host, path] = ORIGIN.exec(origin ?? "") ?? [];

	return {
		root,
		name:
			host === undefined || path === undefined
				? (root.split("/").findLast((part) => part !== "") ?? "folder")
				: `${host}/${path}`,
	};
}

/** The git hash of each file there is; the others are left out. */
export async function blobsOf(
	env: ExecutionEnv,
	root: string,
	files: readonly { readonly id: string; readonly file: string }[],
	context: Context,
): Promise<{ id: string; blob: string }[]> {
	const paths = [...new Set(files.map(({ file }) => file))];

	const hashes = new Map(
		await Promise.all(
			paths.map(async (path) => [path, await git(env, root, ["hash-object", "--", path], context)] as const),
		),
	);

	return files.flatMap(({ id, file }) => {
		const blob = hashes.get(file);

		return blob === undefined ? [] : [{ id, blob }];
	});
}

async function git(
	env: ExecutionEnv,
	folder: string,
	args: readonly string[],
	context: Context,
): Promise<string | undefined> {
	let out = "";

	const ran = await env.exec(
		["git", ...args],
		{
			cwd: folder,
			env: { GIT_TERMINAL_PROMPT: "0" },
			timeout: GIT_SECONDS,
			onOutput: (text, _context, { stream }) => {
				if (stream === "stdout") {
					out += text;
				}
			},
		},
		context,
	);

	const said = out.trim();

	return ran.ok && ran.value.exitCode === 0 && said !== "" ? said : undefined;
}
