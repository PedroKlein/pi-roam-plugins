// What the plugin's server does on its own machine: `repos` and `gh` through the person's login shell (their PATH),
// and the config folder's files. Server code only.
import { execFile } from "node:child_process";
import { readdir, readFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import { cloneUrlOf } from "./identity.ts";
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
const OWNERS_TTL_MS = 10 * 60_000;
const owners = new Map<string, { readonly at: number; readonly names: readonly string[] }>();

/** `~/…` as a full path. */
export function expandHome(folder: string): string {
	return folder === "~" || folder.startsWith("~/") ? join(homedir(), folder.slice(1)) : folder;
}

/** Every local repo, from `repos list --json`. */
export async function localRepos(): Promise<LocalRepo[]> {
	const out = await shell("repos list --json");
	const rows = JSON.parse(out.slice(out.indexOf("["))) as { path: string; fullPath: string }[];

	return rows.map((row) => ({ identity: row.path, path: row.fullPath }));
}

/** Clones `identity` with `repos clone` when it isn't local yet; answers its folder. */
export async function cloneRepo(identity: string): Promise<string> {
	const before = (await localRepos()).find((repo) => repo.identity === identity);

	if (before !== undefined) {
		return before.path;
	}

	await shell(`repos clone ${quote(cloneUrlOf(identity))} -q`, 300_000);
	const after = (await localRepos()).find((repo) => repo.identity === identity);

	if (after === undefined) {
		throw new Error(`repos clone ran, but ${identity} isn't listed by repos list`);
	}

	return after.path;
}

/**
 * The signed-in person's and their orgs' repos matching `query`, on every host `gh` is signed in to (ten per host). A
 * host that fails answers none.
 */
export async function remoteRepos(query: string): Promise<{ identity: string; description: string }[]> {
	const hosts = JSON.parse(await shell("gh auth status --json hosts --jq '.hosts|keys'")) as string[];

	const perHost = await Promise.all(
		hosts.map(async (host) => {
			try {
				return await searchHost(host, query);
			} catch {
				return [];
			}
		}),
	);

	return perHost.flat();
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

async function searchHost(host: string, query: string): Promise<{ identity: string; description: string }[]> {
	const [login, ...orgs] = await ownersOf(host);

	if (login === undefined) {
		return [];
	}

	const scope = [`user:${login}`, ...orgs.map((org) => `org:${org}`)].join(" ");
	const q = encodeURIComponent(`${query} ${scope}`);

	const out = await shell(
		`gh api --hostname ${quote(host)} ${quote(`search/repositories?q=${q}&per_page=10`)} ` +
			`--jq '.items[] | [.full_name, (.description // "")] | @tsv'`,
	);

	return out
		.split("\n")
		.filter((line) => line.trim() !== "")
		.map((line) => {
			const [full = "", description = ""] = line.split("\t");

			return { identity: `${host}/${full}`, description };
		});
}

async function ownersOf(host: string): Promise<readonly string[]> {
	const cached = owners.get(host);

	if (cached !== undefined && Date.now() - cached.at < OWNERS_TTL_MS) {
		return cached.names;
	}

	const login = (await shell(`gh api --hostname ${quote(host)} user --jq .login`)).trim();

	const orgs = (await shell(`gh api --hostname ${quote(host)} 'user/orgs?per_page=100' --jq '.[].login'`))
		.split("\n")
		.map((line) => line.trim())
		.filter((line) => line !== "");

	const names = [login, ...orgs].filter((name) => name !== "");
	owners.set(host, { at: Date.now(), names });

	return names;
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

function quote(text: string): string {
	return `'${text.replaceAll("'", "'\\''")}'`;
}
