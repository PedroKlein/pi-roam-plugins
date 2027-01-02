// Tries every plugin of a repo with another version of Pi Roam, on data that the version running now saved.
import { existsSync } from "node:fs";
import { cp, mkdir, mkdtemp, readdir, rename, rm, symlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import type { RoamResult, Tried } from "../src/results.ts";
import { linkModules } from "./before.ts";
import { besides, type Plugin } from "./plugins.ts";
import { type Ran, run } from "./run.ts";
import { forget, type Opened, type Saved } from "./update.ts";

const AT_ONCE = 3;
const TEXT_MAX = 4000;
const INSTALL_MS = 300_000;
const PACKAGE = "@earendil-works/pi-roam";

export interface RoamOptions {
	/** Any plugin of the repo. */
	readonly folder: string;
	readonly root: string;
	readonly now: { readonly version: string; readonly roam: string };
	/** The newest without one. */
	readonly version?: string;
	readonly cache: string;
	readonly step: (text: string) => void;
}

export async function tryRoam({ folder, root, now, version, cache, step }: RoamOptions): Promise<RoamResult> {
	step("install");
	const next = version ?? (await newest());
	const roam = await installed(next, cache);
	const plugins = await besides(folder);
	const copy = await copyWith(root, relative(root, dirname(folder)), roam);
	const waiting = [...plugins];
	const tried: Tried[] = [];

	const work = async (): Promise<void> => {
		for (let plugin = waiting.shift(); plugin !== undefined; plugin = waiting.shift()) {
			tried.push(await tryOne({ plugin, root, copy, now: now.roam, next: roam }));
			step(`${String(tried.length)}/${String(plugins.length)}`);
		}
	};

	try {
		await Promise.all(Array.from({ length: AT_ONCE }, work));
	} finally {
		await rm(copy, { recursive: true, force: true });
	}

	return { now: now.version, next, plugins: tried.sort((a, b) => a.title.localeCompare(b.title)) };
}

interface OneOptions {
	readonly plugin: Plugin;
	readonly root: string;
	readonly copy: string;
	readonly now: string;
	readonly next: string;
}

async function tryOne({ plugin, root, copy, now, next }: OneOptions): Promise<Tried> {
	const { name, title, folder } = plugin;

	const tell = (state: Tried["state"], step: Tried["step"], text: string): Tried => ({
		name,
		title,
		state,
		...(step === undefined ? {} : { step }),
		text: text.trim().slice(0, TEXT_MAX),
	});

	const save = await bench(now, { command: "save", folder });
	const saved = save.result as Saved | undefined;

	if (saved === undefined) {
		return tell("untried", undefined, save.error);
	}

	if (saved.errors.length > 0) {
		await forget(saved);

		return tell("untried", undefined, saved.errors.join("\n"));
	}

	const open = await bench(next, { command: "open", folder, saved });
	const opened = open.result as Opened | undefined;

	if (opened === undefined) {
		await forget(saved);

		return tell("needs", "start", open.error);
	}

	const { errors, pageErrors, kept } = opened;

	if (errors.length > 0 || kept.some((each) => each.opened < each.saved)) {
		return tell("needs", "update", errors.join("\n"));
	}

	if (pageErrors.length > 0) {
		return tell("needs", "page", pageErrors.join("\n"));
	}

	const types = await typesIn(join(copy, folder.slice(root.length)), copy);

	// What fails today too isn't the new version's doing.
	return types.code !== 0 && (await typesIn(folder, root)).code === 0
		? tell("needs", "types", types.output.replaceAll(copy, ""))
		: { name, title, state: "works" };
}

const typesIn = async (folder: string, root: string): Promise<Ran> => {
	const tsc = join(root, "node_modules", ".bin", "tsc");

	return existsSync(tsc) && existsSync(join(folder, "tsconfig.json"))
		? run(tsc, ["--noEmit", "-p", folder], { cwd: root })
		: { code: 0, output: "" };
};

/** Runs one command of the bench on the Pi Roam in `roam`, as a module is loaded only once in a process. */
async function bench(roam: string, request: object): Promise<{ readonly result?: unknown; readonly error: string }> {
	const here = dirname(fileURLToPath(import.meta.url));

	const { output } = await run(
		process.execPath,
		["--disable-warning=ExperimentalWarning", "--import", join(here, "resolve.ts"), join(here, "main.ts")],
		{ env: { WORKBENCH_ROAM: roam }, input: `${JSON.stringify(request)}\n` },
	);

	for (const line of output.split("\n")) {
		if (line.startsWith('{"result":')) {
			return { result: (JSON.parse(line) as { readonly result: unknown }).result, error: "" };
		}

		if (line.startsWith('{"error":')) {
			return { error: (JSON.parse(line) as { readonly error: string }).error };
		}
	}

	return { error: output.slice(-TEXT_MAX) };
}

async function newest(): Promise<string> {
	const { version } = (await (await fetch(`https://registry.npmjs.org/${PACKAGE}/latest`)).json()) as {
		readonly version: string;
	};

	return version;
}

/** The folder whose `node_modules` hold Pi Roam `version`, installed once. */
async function installed(version: string, cache: string): Promise<string> {
	const folder = join(cache, `roam-${version}`);

	if (existsSync(folder)) {
		return folder;
	}

	await mkdir(cache, { recursive: true });
	const made = await mkdtemp(join(cache, "installing-"));
	const npm = join(dirname(process.execPath), "npm");

	const { code, output } = await run(
		existsSync(npm) ? npm : "npm",
		["install", "--prefix", made, "--ignore-scripts", "--no-audit", "--no-fund", `${PACKAGE}@${version}`],
		{ cwd: made, timeout: INSTALL_MS, env: { PATH: `${dirname(process.execPath)}:${process.env["PATH"] ?? ""}` } },
	);

	if (code !== 0) {
		await rm(made, { recursive: true, force: true });
		throw new Error(output.trim().slice(-TEXT_MAX));
	}

	await rename(made, folder);

	return folder;
}

/** A copy of the repo beside another Pi Roam, for TypeScript, which has no other way to be told. */
async function copyWith(root: string, plugins: string, roam: string): Promise<string> {
	const copy = await mkdtemp(join(tmpdir(), "workbench-types-"));

	await cp(root, copy, {
		recursive: true,
		filter: (from) => !["node_modules", ".git"].includes(basename(from)),
	});

	const modules = join(copy, "node_modules");
	await mkdir(modules);

	for (const name of await readdir(join(root, "node_modules"))) {
		if (name !== "@earendil-works") {
			await symlink(join(root, "node_modules", name), join(modules, name));
		}
	}

	await symlink(join(roam, "node_modules", "@earendil-works"), join(modules, "@earendil-works"));
	await linkModules(root, copy, plugins);

	return copy;
}
