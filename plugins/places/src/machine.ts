// What the plugin's server does on its own machine: `repos` through the person's login shell (their PATH),
// and the config folder's files. Server code only.
import { execFile } from "node:child_process";
import { cp, mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { isAbsolute, join, relative, sep } from "node:path";
import { type PlaceFile, parsePlaceFile } from "./place-file.ts";
import { skillHeader } from "./skill-file.ts";

/** A local repo: its identity and folder. */
export interface LocalRepo {
	readonly identity: string;
	readonly path: string;
}

/** A skill a config folder holds. */
export interface FolderSkill {
	readonly name: string;
	readonly description: string;
	readonly path: string;
}

/** A folder holding a place, as import reads it: its `place.json`, instructions, memory and the places in it. */
export interface PlaceTree {
	/** The folder, as the place's config folder keeps it (`host/owner/repo/…` inside a local repo, else its path). */
	readonly folder: string;
	readonly file: PlaceFile;
	readonly memory: string | undefined;
	readonly children: readonly PlaceTree[];
}

/** A place as export writes it: its folder's name, `place.json`, instructions, skills to copy, memory and children. */
export interface PlaceExport {
	readonly dir: string;
	readonly placeJson: Record<string, unknown>;
	readonly instructions: string;
	readonly skillsFrom: string | undefined;
	readonly memory: string | undefined;
	readonly children: readonly PlaceExport[];
}

const LOCAL_TTL_MS = 60_000;
const REPO_FOLDER = /^([^/\s]+\.[^/\s]+\/[^/\s]+\/[^/\s]+)(\/.*)?$/;
let localCache: { readonly at: number; readonly repos: Promise<LocalRepo[]> } | undefined;

/** `~/…` as a full path. */
export function expandHome(folder: string): string {
	return folder === "~" || folder.startsWith("~/") ? join(homedir(), folder.slice(1)) : folder;
}

/**
 * A config folder as a full path: `~/…` expanded, and `host/owner/repo/…` (a folder inside a repo, the same on every
 * machine) inside that repo's local worktree. Throws when the repo isn't cloned here.
 */
export async function folderPath(folder: string): Promise<string> {
	const match = REPO_FOLDER.exec(folder);

	if (match === null || isAbsolute(folder) || folder.startsWith("~")) {
		return expandHome(folder);
	}

	const [, identity = "", rest = ""] = match;
	const repo = (await cachedLocalRepos()).find((r) => r.identity === identity);

	if (repo === undefined) {
		throw new Error(`${identity} isn't cloned on this machine (repos resolve ${identity} --clone)`);
	}

	return join(repo.path, rest);
}

/** `path` as a config folder keeps it: `host/owner/repo/…` inside a local repo's worktree, else `~/…` or itself. */
export async function portableFolder(path: string): Promise<string> {
	const full = expandHome(path);

	for (const repo of await cachedLocalRepos()) {
		const inside = relative(repo.path, full);

		if (inside === "" || (!inside.startsWith("..") && !isAbsolute(inside))) {
			return inside === "" ? repo.identity : `${repo.identity}/${inside.split(sep).join("/")}`;
		}
	}

	const home = homedir();

	return full === home || full.startsWith(`${home}${sep}`) ? `~${full.slice(home.length)}` : full;
}

/** The place in `folder` (its `place.json`) and, recursively, the places in its subfolders. */
export async function readTree(folder: string): Promise<PlaceTree> {
	const full = await folderPath(folder);
	const text = await readText(join(full, "place.json"));

	if (text === undefined) {
		throw new Error(`${full} has no place.json`);
	}

	const entries = await readdir(full, { withFileTypes: true });
	const children: PlaceTree[] = [];

	for (const entry of entries.sort((a, b) => a.name.localeCompare(b.name))) {
		if (entry.isDirectory() && entry.name !== "skills" && !entry.name.startsWith(".")) {
			const sub = join(full, entry.name);

			if ((await readText(join(sub, "place.json"))) !== undefined) {
				children.push(await readTree(sub));
			}
		}
	}

	return {
		folder: await portableFolder(full),
		file: parsePlaceFile(text),
		memory: await readText(join(full, "memory.md")),
		children,
	};
}

/**
 * Writes `place` into `parent/<dir>` (and its children inside it): `place.json`, `instructions.md`, a copy of its
 * skills and `memory.md`. Refuses a folder that holds something other than a place. Answers the folders written.
 */
export async function writeExport(parent: string, place: PlaceExport): Promise<string[]> {
	const dir = join(expandHome(parent), place.dir);
	const existing: string[] = await readdir(dir).catch(() => []);

	if (existing.length > 0 && !existing.includes("place.json")) {
		throw new Error(`${dir} exists and holds no place.json: export into an empty folder or a place's own`);
	}

	await mkdir(dir, { recursive: true });
	await writeFile(join(dir, "place.json"), `${JSON.stringify(place.placeJson, null, "\t")}\n`);

	if (place.instructions.trim() !== "") {
		await writeFile(join(dir, "instructions.md"), `${place.instructions.trim()}\n`);
	}

	if (place.skillsFrom !== undefined) {
		const from = join(await folderPath(place.skillsFrom), "skills");

		if ((await readdir(from).catch(() => [])).length > 0 && from !== join(dir, "skills")) {
			await cp(from, join(dir, "skills"), { recursive: true });
		}
	}

	if (place.memory !== undefined && place.memory.trim() !== "") {
		await writeFile(join(dir, "memory.md"), `${place.memory.trim()}\n`);
	}

	const written = [dir];

	for (const child of place.children) {
		written.push(...(await writeExport(dir, child)));
	}

	return written;
}

/** A repo as `repos` answers it in JSON: `worktree` is the folder to work in, empty when a bare repo lacks it. */
interface ReposEntry {
	readonly path: string;
	readonly fullPath: string;
	readonly worktree?: string;
}

/** Every local repo, from `repos list --json`, each with the folder to work in. */
export async function localRepos(): Promise<LocalRepo[]> {
	const rows = parseJson(await shell("repos list --json")) as ReposEntry[];

	return rows.map((row) => ({ identity: row.path, path: workFolder(row) }));
}

/** `localRepos`, kept for a minute: resolving config folders shouldn't run `repos` on every prompt. */
export async function cachedLocalRepos(): Promise<LocalRepo[]> {
	if (localCache === undefined || Date.now() - localCache.at > LOCAL_TTL_MS) {
		const repos = localRepos();
		localCache = { at: Date.now(), repos };

		repos.catch(() => {
			localCache = undefined;
		});
	}

	return localCache.repos;
}

/** Clones `identity` with `repos resolve --clone` when it isn't local yet; answers the folder to work in. */
export async function cloneRepo(identity: string): Promise<string> {
	localCache = undefined;

	return workFolder(parseJson(await shell(`repos resolve ${quote(identity)} --clone --json`, 300_000)) as ReposEntry);
}

/**
 * The repos not cloned yet that match `query`, from `repos search --remote`: the signed-in person's and their orgs'
 * repos on every account `gh` is signed in to. An account that fails answers none.
 */
export async function remoteRepos(query: string): Promise<{ identity: string; description: string }[]> {
	const rows = parseJson(await shell(`repos search ${quote(query)} --remote --json`, 60_000)) as {
		identity: string;
		description: string;
		local: boolean;
	}[];

	return rows.filter((row) => !row.local).map((row) => ({ identity: row.identity, description: row.description }));
}

/** A config folder's `instructions.md` (`""` when there is none). */
export async function readInstructions(folder: string): Promise<string> {
	return (await readText(join(await folderPath(folder), "instructions.md"))) ?? "";
}

/** A config folder's `place.json` text, `undefined` when there is none. */
export async function readPlaceJson(folder: string): Promise<string | undefined> {
	return readText(join(await folderPath(folder), "place.json"));
}

/** The skills in a config folder's `skills/`: each folder's `SKILL.md`, by name. */
export async function readSkills(folder: string): Promise<FolderSkill[]> {
	const dir = join(await folderPath(folder), "skills");
	const entries = await readdir(dir, { withFileTypes: true }).catch(() => []);
	const skills: FolderSkill[] = [];

	for (const entry of entries.filter((e) => e.isDirectory()).sort((a, b) => a.name.localeCompare(b.name))) {
		const path = join(dir, entry.name, "SKILL.md");
		const text = await readText(path);

		if (text !== undefined) {
			const header = skillHeader(text);

			skills.push({
				name: header.name === "" ? entry.name : header.name,
				description: header.description,
				path,
			});
		}
	}

	return skills;
}

async function readText(path: string): Promise<string | undefined> {
	try {
		return await readFile(path, "utf8");
	} catch {
		return undefined;
	}
}

async function shell(command: string, timeout = 20_000): Promise<string> {
	const login = process.env["SHELL"] ?? "/bin/zsh";

	return new Promise((resolve, reject) => {
		execFile(login, ["-lic", command], { timeout, maxBuffer: 20_000_000 }, (error, stdout, stderr) => {
			if (error === null) {
				resolve(stdout);

				return;
			}

			const said = stderr.trim() === "" ? error.message : stderr.trim();
			reject(new Error(saidError(stdout) ?? `${command}: ${said}`));
		});
	});
}

function workFolder(entry: ReposEntry): string {
	return entry.worktree === undefined || entry.worktree === "" ? entry.fullPath : entry.worktree;
}

/** The error `repos --json` answers. A login shell's startup files can write to the error output, so that comes second. */
function saidError(out: string): string | undefined {
	try {
		const { error } = parseJson(out) as { readonly error?: unknown };

		return typeof error === "string" ? error : undefined;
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
