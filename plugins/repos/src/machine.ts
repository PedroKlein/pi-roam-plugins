// What the server does on its own machine: `repos` through the person's login shell (their PATH), `git` in the repos'
// folders, and `repos.json`. Server code only.
import { execFile } from "node:child_process";
import { access, mkdir, readFile, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import type { Found, Move } from "../contract.ts";
import { identityOf, sameRepo } from "./identity.ts";
import { otherVersion, rangesInGoMod, rangesInPackageJson } from "./versions.ts";

const LOCAL_TTL_MS = 60_000;
const VISIBILITY_TTL_MS = 600_000;
const LINES_SHOWN = 60;
const LINE_MAX = 300;
const FILE = "repos.json";

/** A repo as `repos --json` answers it; `worktree` is the folder to work in, empty when a bare repo lacks it. */
interface ReposEntry {
	readonly path: string;
	readonly fullPath: string;
	readonly worktree?: string;
	readonly version?: string;
}

const visibilities = new Map<string, { readonly at: number; readonly visibility: Visibility }>();

let localCache: { readonly at: number; readonly repos: Promise<ReposEntry[]> } | undefined;

/** Clones `repo` when it isn't here and answers its folder, at `version` when given, with the tag or commit found. */
export async function getRepo(
	repo: string,
	version: string | undefined,
): Promise<{ readonly path: string; readonly version: string | undefined }> {
	localCache = undefined;
	const at = version === undefined ? "" : ` --at ${quote(version)}`;
	const entry = parseJson(await shell(`repos resolve ${quote(repo)} --clone${at} --json`, 600_000)) as ReposEntry;

	return { path: workFolder(entry), version: entry.version };
}

/** The folder of `repo` on this machine, `undefined` when it isn't here. */
export async function localFolder(repo: string): Promise<string | undefined> {
	const entry = (await localRepos()).find(({ path }) => sameRepo(path, repo));

	return entry === undefined ? undefined : workFolder(entry);
}

export async function exists(path: string): Promise<boolean> {
	return access(path).then(
		() => true,
		() => false,
	);
}

/** The repo `folder` is in, from its origin, with the checkout's top folder. */
export async function repoOf(folder: string): Promise<{ readonly repo: string; readonly root: string } | undefined> {
	const [origin, root] = await Promise.all([
		git(folder, ["remote", "get-url", "origin"]),
		git(folder, ["rev-parse", "--show-toplevel"]),
	]);

	const repo = origin.ok ? identityOf(origin.out) : undefined;

	return repo === undefined || !root.ok ? undefined : { repo, root: root.out.trim() };
}

/** Whether `file` of the checkout at `root` is committed as it is now. */
export async function committed(root: string, file: string): Promise<boolean> {
	const status = await git(root, ["status", "--porcelain", "--ignored", "--", file]);

	return status.ok && status.out.trim() === "";
}

export type Visibility = Move["visibility"];

/** Who can see `repo`, as `gh` says. One it doesn't find counts as private: the person can't see it either. */
export async function visibilityOf(repo: string): Promise<Visibility> {
	const key = repo.toLowerCase();
	const known = visibilities.get(key);

	if (known !== undefined && Date.now() - known.at < VISIBILITY_TTL_MS) {
		return known.visibility;
	}

	const [host = "", ...path] = repo.split("/");
	const query = `gh api --hostname ${quote(host)} ${quote(`repos/${path.join("/")}`)} --jq .visibility`;

	const visibility = await shell(query).then(
		(out): Visibility => (out.trim().split("\n").at(-1) === "public" ? "public" : "private"),
		(error: unknown): Visibility => (String(error).includes("HTTP 404") ? "private" : "unknown"),
	);

	visibilities.set(key, { at: Date.now(), visibility });

	return visibility;
}

/** The version of `repo` that the checkout at `root` names, when `version` isn't it. */
export async function versionUsed(
	root: string,
	{ repo, version, package: name }: { readonly repo: string; readonly version?: string; readonly package?: string },
): Promise<string | undefined> {
	if (version === undefined) {
		return undefined;
	}

	const listed = await git(root, ["ls-files", "-z", "--", "package.json", "**/package.json", "go.mod", "**/go.mod"]);
	const files = listed.out.split("\0").filter((file) => file !== "");

	const ranges = await Promise.all(
		files.map(async (file) => {
			const text = (await readText(join(root, file))) ?? "";

			if (file.endsWith("go.mod")) {
				return rangesInGoMod(text, repo);
			}

			return name === undefined ? [] : rangesInPackageJson(text, name);
		}),
	);

	return otherVersion(version, ranges.flat());
}

/** The name in the package.json at the top of `root`. */
export async function packageName(root: string): Promise<string | undefined> {
	try {
		const { name } = JSON.parse((await readText(join(root, "package.json"))) ?? "{}") as { name?: unknown };

		return typeof name === "string" && name !== "" ? name : undefined;
	} catch {
		return undefined;
	}
}

/** The lines of the tracked files in `root` that match `text`, an extended regular expression. */
export async function searchCode(root: string, text: string): Promise<Omit<Found, "path">> {
	const found = await git(root, ["grep", "-n", "-I", "-E", "-e", text]);

	if (!found.ok && found.error !== "") {
		throw new Error(found.error);
	}

	const lines = found.out.split("\n").filter((line) => line !== "");

	return {
		lines: lines.slice(0, LINES_SHOWN).map((line) => line.slice(0, LINE_MAX)),
		more: lines.length > LINES_SHOWN,
	};
}

/** The text of `folder`'s `repos.json`, `undefined` when there is none. */
export async function readReposFile(folder: string): Promise<string | undefined> {
	return readText(join(expandHome(folder), FILE));
}

/** Writes `text` as `folder`'s `repos.json`; answers its path. */
export async function writeReposFile(folder: string, text: string): Promise<string> {
	const path = join(expandHome(folder), FILE);
	await mkdir(expandHome(folder), { recursive: true });
	await writeFile(path, text);

	return path;
}

async function localRepos(): Promise<ReposEntry[]> {
	if (localCache === undefined || Date.now() - localCache.at > LOCAL_TTL_MS) {
		const repos = shell("repos list --json").then((out) => parseJson(out) as ReposEntry[]);
		localCache = { at: Date.now(), repos };

		repos.catch(() => {
			localCache = undefined;
		});
	}

	return localCache.repos;
}

function workFolder({ worktree, fullPath }: ReposEntry): string {
	return worktree === undefined || worktree === "" ? fullPath : worktree;
}

function expandHome(folder: string): string {
	return folder === "~" || folder.startsWith("~/") ? join(homedir(), folder.slice(1)) : folder;
}

async function readText(path: string): Promise<string | undefined> {
	try {
		return await readFile(path, "utf8");
	} catch {
		return undefined;
	}
}

interface GitAnswer {
	readonly ok: boolean;
	readonly out: string;
	readonly error: string;
}

async function git(folder: string, args: readonly string[]): Promise<GitAnswer> {
	return new Promise((resolve) => {
		execFile("git", ["-C", folder, ...args], { timeout: 20_000, maxBuffer: 50_000_000 }, (error, out, stderr) => {
			resolve({ ok: error === null, out, error: stderr.trim() });
		});
	});
}

async function shell(command: string, timeout = 20_000): Promise<string> {
	const login = process.env["SHELL"] ?? "/bin/zsh";

	return new Promise((resolve, reject) => {
		execFile(login, ["-lic", command], { timeout, maxBuffer: 20_000_000 }, (error, out, stderr) => {
			if (error === null) {
				resolve(out);

				return;
			}

			reject(new Error(errorIn(out) ?? (stderr.trim() === "" ? error.message : stderr.trim())));
		});
	});
}

/** What `repos --json` says went wrong: it answers errors on stdout. */
function errorIn(out: string): string | undefined {
	try {
		return (parseJson(out) as { error?: string }).error;
	} catch {
		return undefined;
	}
}

/** JSON from a command's output, skipping anything the login shell printed before it. */
function parseJson(out: string): unknown {
	const start = out.search(/[[{]/);

	return JSON.parse(start < 0 ? out : out.slice(start));
}

function quote(text: string): string {
	return `'${text.replaceAll("'", "'\\''")}'`;
}
