// A thread's worktree, made by the `repos` command through the person's login shell (their PATH). Server code only.
import { execFile } from "node:child_process";

/** A branch name for a thread called `name`. */
export function branchOf(name: string): string {
	const words = name
		.normalize("NFKD")
		.toLowerCase()
		.replaceAll(/[^a-z0-9]+/g, "-")
		.replaceAll(/^-+|-+$/g, "")
		.slice(0, 60);

	return `thread/${words === "" ? "work" : words}`;
}

/** Makes a worktree of `repo` on `branch`; answers its folder. */
export async function makeWorktree(repo: string, branch: string): Promise<string> {
	const out = await shell(`repos wt -r ${quote(repo)} ${quote(branch)} --json`);
	const { path } = JSON.parse(out.slice(Math.max(0, out.search(/\{/)))) as { readonly path: string };

	return path;
}

async function shell(command: string): Promise<string> {
	return new Promise((resolve, reject) => {
		execFile(process.env["SHELL"] ?? "/bin/zsh", ["-lic", command], { timeout: 60_000 }, (error, stdout, stderr) => {
			if (error === null) {
				resolve(stdout);
			} else {
				reject(
					new Error(
						`${command}: ${[stdout.trim(), stderr.trim(), error.message].find((text) => text !== "") ?? ""}`,
					),
				);
			}
		});
	});
}

function quote(text: string): string {
	return `'${text.replaceAll("'", "'\\''")}'`;
}
