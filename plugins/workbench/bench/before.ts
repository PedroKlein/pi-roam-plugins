// The version before the one being built: the one this Pi runs, when that is another folder, else the one in git.
import { existsSync } from "node:fs";
import { mkdtemp, readdir, readFile, realpath, rm, symlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, relative } from "node:path";
import type { UpdateResult } from "../src/results.ts";
import { type Ran, run } from "./run.ts";

export interface Before {
	readonly folder: string;
	readonly from: Omit<UpdateResult["from"], "version">;
	readonly forget: () => Promise<void>;
}

export interface BeforeOptions {
	readonly folder: string;
	/** The folder this Pi runs the plugin from, if it has it. */
	readonly installed?: string;
	readonly ref?: string;
}

/** Undefined for a plugin that has no version before this one. */
export async function versionBefore({ folder, installed, ref }: BeforeOptions): Promise<Before | undefined> {
	const here = await realpath(folder);

	if (ref === undefined && installed !== undefined && (await realpath(installed)) !== here) {
		return {
			folder: installed,
			from: { source: "installed", name: installed },
			forget: async () => Promise.resolve(),
		};
	}

	const root = await rootOf(here);
	const git = async (...args: readonly string[]): Promise<Ran> => run("git", args, { cwd: root });
	const path = relative(root, here);
	const commit = ref ?? (await lastOther(git, path));

	if (commit === undefined || (await git("cat-file", "-e", `${commit}:${path}/plugin.json`)).code !== 0) {
		if (ref !== undefined) {
			throw new Error(`${ref} has no ${path}`);
		}

		return undefined;
	}

	const copy = await mkdtemp(join(tmpdir(), "workbench-before-"));
	const packed = join(copy, "before.tar");
	// With the plugins beside it, as it may stand on some of them.
	const made = await git("archive", "--output", packed, commit, dirname(path));

	if (made.code !== 0 || (await run("tar", ["-xf", packed, "-C", copy])).code !== 0) {
		throw new Error(made.output);
	}

	await linkModules(root, copy, dirname(path));
	const { output: name } = await git("log", "-1", "--format=%h", commit);

	return {
		folder: join(copy, path),
		from: { source: "git", name: ref ?? name.trim() },
		forget: async () => rm(copy, { recursive: true, force: true }),
	};
}

/** The last commit whose version of the folder isn't this one: on the main branch when there is work on top of it. */
async function lastOther(git: (...args: string[]) => Promise<Ran>, path: string): Promise<string | undefined> {
	const main = await mainOf(git);
	const fork = main === undefined ? "HEAD" : (await git("merge-base", "HEAD", main)).output.trim();
	const isChanged = (await git("status", "--porcelain", "--", path)).output.trim() !== "";

	if (isChanged || (await git("diff", "--quiet", fork, "HEAD", "--", path)).code !== 0) {
		return fork;
	}

	const { output } = await git("log", "-2", "--format=%H", "HEAD", "--", path);

	return output.trim().split("\n")[1];
}

async function mainOf(git: (...args: string[]) => Promise<Ran>): Promise<string | undefined> {
	for (const name of ["origin/HEAD", "origin/main", "origin/master", "main", "master"]) {
		if ((await git("rev-parse", "--verify", "--quiet", `${name}^{commit}`)).code === 0) {
			return name;
		}
	}

	return undefined;
}

export async function rootOf(folder: string): Promise<string> {
	const { code, output } = await run("git", ["rev-parse", "--show-toplevel"], { cwd: folder });

	return code === 0 ? realpath(output.trim()) : dirname(folder);
}

/** Gives a copy of the repo the packages that the repo and each of its plugins have. */
export async function linkModules(root: string, copy: string, plugins: string): Promise<void> {
	const link = async (folder: string): Promise<void> => {
		const from = join(root, folder, "node_modules");
		const to = join(copy, folder, "node_modules");

		if (existsSync(from) && !existsSync(to)) {
			await symlink(from, to);
		}
	};

	await link(".");

	if (!existsSync(join(copy, plugins))) {
		return;
	}

	for (const name of await readdir(join(copy, plugins))) {
		if (existsSync(join(copy, plugins, name, "package.json"))) {
			await link(join(plugins, name));
		}
	}
}

/** The files that have to name each plugin, as the repo's `.roam/workbench.json` lists them. */
export async function mentionsOf(root: string): Promise<string[]> {
	const text = await readFile(join(root, ".roam", "workbench.json"), "utf8").catch(() => "{}");
	const { mentions } = JSON.parse(text) as { readonly mentions?: unknown };

	return Array.isArray(mentions)
		? mentions.filter((file): file is string => typeof file === "string" && !file.includes(".."))
		: [];
}
