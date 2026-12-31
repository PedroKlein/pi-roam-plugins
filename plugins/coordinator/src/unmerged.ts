// Whether a thread's folder still holds work that nobody merged. Server code only.
import { execFile } from "node:child_process";

const BASES = ["origin/HEAD", "origin/main", "origin/master", "main", "master"];

/** Whether `folder` is a git repo with uncommitted changes, or with commits that would change its main branch. */
export async function hasUnmerged(folder: string): Promise<boolean> {
	const changes = await git(folder, "status", "--porcelain");

	if (changes === undefined) {
		return false;
	}

	return changes !== "" || !(await Promise.all(BASES.map(async (base) => isIn(folder, base)))).includes(true);
}

/** Merging again would change nothing, which is also so after a squash or a rebase. */
async function isIn(folder: string, base: string): Promise<boolean> {
	const tree = await git(folder, "rev-parse", "--verify", "--quiet", `${base}^{tree}`);

	return tree !== undefined && tree === (await git(folder, "merge-tree", "--write-tree", base, "HEAD"));
}

/** What git answers; `undefined` when it fails. */
const git = async (folder: string, ...args: readonly string[]): Promise<string | undefined> =>
	new Promise((resolve) => {
		execFile("git", ["-C", folder, ...args], { timeout: 30_000 }, (error, stdout) => {
			resolve(error === null ? stdout.trim() : undefined);
		});
	});
