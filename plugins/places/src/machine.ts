// What the plugin's server does on its own machine: `repos` through the person's login shell (their PATH),
// and the config folder's files. Server code only.
import { execFile } from "node:child_process";
import { readdir, readFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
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

const SHELL = process.env["SHELL"] ?? "/bin/zsh";

/** `~/…` as a full path. */
export function expandHome(folder: string): string {
	return folder === "~" || folder.startsWith("~/") ? join(homedir(), folder.slice(1)) : folder;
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

/** Clones `identity` with `repos resolve --clone` when it isn't local yet; answers the folder to work in. */
export async function cloneRepo(identity: string): Promise<string> {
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
	return (await readText(join(expandHome(folder), "instructions.md"))) ?? "";
}

/** A config folder's `place.json` text, `undefined` when there is none. */
export async function readPlaceJson(folder: string): Promise<string | undefined> {
	return readText(join(expandHome(folder), "place.json"));
}

/** The skills in a config folder's `skills/`: each folder's `SKILL.md`, by name. */
export async function readSkills(folder: string): Promise<FolderSkill[]> {
	const dir = join(expandHome(folder), "skills");
	const entries = await readdir(dir, { withFileTypes: true }).catch(() => []);
	const skills: FolderSkill[] = [];

	for (const entry of entries.filter((e) => e.isDirectory()).sort((a, b) => a.name.localeCompare(b.name))) {
		const path = join(dir, entry.name, "SKILL.md");
		const text = await readText(path);

		if (text !== undefined) {
			const header = skillHeader(text);
			skills.push({ name: header.name === "" ? entry.name : header.name, description: header.description, path });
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
	return new Promise((resolve, reject) => {
		execFile(SHELL, ["-lic", command], { timeout, maxBuffer: 20_000_000 }, (error, stdout, stderr) => {
			if (error === null) {
				resolve(stdout);

				return;
			}

			reject(new Error(`${command}: ${stderr.trim() === "" ? error.message : stderr.trim()}`));
		});
	});
}

function workFolder(entry: ReposEntry): string {
	return entry.worktree === undefined || entry.worktree === "" ? entry.fullPath : entry.worktree;
}

/** JSON from a command's output, skipping anything the login shell printed before it. */
function parseJson(out: string): unknown {
	const start = out.search(/[[{]/);

	return JSON.parse(start < 0 ? out : out.slice(start));
}

function quote(text: string): string {
	return `'${text.replaceAll("'", "'\\''")}'`;
}
