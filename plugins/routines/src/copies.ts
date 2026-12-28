// A run's own copy of the code: a git worktree on a new branch, beside the repository its routine works in.
import type { FolderPath, PersonId, WorkspaceId } from "@earendil-works/pi-roam/v1";
import type { Location } from "@earendil-works/pi-roam/v1/harness";
import type { MachineKeep } from "@earendil-works/pi-roam/v1/server/environments";
import type { Copy } from "../contract.ts";
import { type Reached, reached } from "./machine.ts";
import type { ServerCtx } from "./people.ts";

const SECONDS = 120;

interface Whose {
	readonly workspace: WorkspaceId;
	readonly person: PersonId;
	/** Without: where new sessions of the workspace work. */
	readonly at?: Location | undefined;
}

/**
 * Makes the copy for `run`, from the last commit in the folder the routine works in. Again for the same run it answers
 * the one that is there.
 */
export async function copyFor(
	{ run, name, ...whose }: Whose & { readonly run: string; readonly name: string },
	keep: MachineKeep,
	ctx: ServerCtx,
): Promise<Copy> {
	const { host, machine, folder } = await reached(whose, keep, ctx);
	const git = gitOn(host, ctx);

	const { ok, out } = await git(folder, "rev-parse", "--show-toplevel", "--show-prefix");
	const [top = "", prefix = ""] = out.split("\n");

	if (!ok || top === "") {
		throw new Error(`${folder} is in no git repository, so a run can't have its own copy`);
	}

	const branch = `${plain(name)}-${run.slice(-8)}`;
	const { out: known } = await git(top, "worktree", "list", "--porcelain");

	// The worktrees of a bare clone lie side by side in one folder.
	const bare = known.split("\n\n", 1)[0]?.split("\n").includes("bare") === true;
	const tree = bare ? `${top.slice(0, top.lastIndexOf("/"))}/${branch}` : `${top}-${branch}`;

	if (!known.split("\n").includes(`worktree ${tree}`)) {
		const added = await git(top, "worktree", "add", "-b", branch, tree, "HEAD");

		if (!added.ok) {
			throw new Error(`git made no copy: ${added.out.trim().split("\n").at(-1) ?? ""}`);
		}
	}

	const below = prefix.replace(/\/$/u, "");
	const at = { machine, folder: (below === "" ? tree : `${tree}/${below}`) as FolderPath };

	return { at, top, tree, branch, left: false };
}

/** Removes `copy`, unless it has changes that are in no commit. Its branch goes too when it has no commit of its own. */
export async function dropCopy(
	{ at, top, tree, branch }: Copy,
	whose: Whose,
	keep: MachineKeep,
	ctx: ServerCtx,
): Promise<{ readonly removed: boolean; readonly branch: string }> {
	const { host } = await reached({ ...whose, at }, keep, ctx);
	const git = gitOn(host, ctx);

	if (!(await git(top, "worktree", "remove", tree)).ok) {
		return { removed: false, branch };
	}

	return { removed: true, branch: (await git(top, "branch", "-d", branch)).ok ? "" : branch };
}

function plain(name: string): string {
	const words = name
		.normalize("NFKD")
		.toLowerCase()
		.replace(/\p{M}+/gu, "")
		.replace(/[^a-z0-9]+/gu, "-")
		.slice(0, 30)
		.replace(/^-+|-+$/gu, "");

	return words === "" ? "routine" : words;
}

const gitOn =
	(host: Reached["host"], ctx: ServerCtx) =>
	async (cwd: string, ...args: readonly string[]): Promise<{ readonly ok: boolean; readonly out: string }> => {
		let out = "";

		const ran = await host.env.exec(
			["git", ...args],
			{
				cwd,
				timeout: SECONDS,
				onOutput: (text) => {
					out += text;
				},
			},
			ctx,
		);

		return ran.ok ? { ok: ran.value.exitCode === 0, out } : { ok: false, out: ran.error.message };
	};
