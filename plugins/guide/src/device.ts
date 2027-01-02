// What Guide looks up on Pi's machine: the plugins' folders beside its own, their pictures, and the programs they need.
// Server code only.
import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, mkdtemp, readFile, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";
import { type Need, nameOf, PICTURES, type Pictured, type PluginId } from "./catalog.ts";

const PRACTICE = "guide-demo-";
const CHECK_MS = 20_000;

/** The folder of plugin `id` beside Guide's own folder `guide`. */
export async function folderOf(id: PluginId, guide: string): Promise<string | null> {
	try {
		const folder = join(dirname(await realpath(guide)), id);
		const { name } = JSON.parse(await readFile(join(folder, "plugin.json"), "utf8")) as { readonly name?: unknown };

		return name === nameOf(id) ? folder : null;
	} catch {
		return null;
	}
}

export async function pictureOf(id: Pictured, guide: string): Promise<string | null> {
	const [plugin = "", picture = ""] = PICTURES[id].split("/");

	try {
		const file = join(dirname(await realpath(guide)), plugin, "images", `${picture}.webp`);

		return `data:image/webp;base64,${await readFile(file, "base64")}`;
	} catch {
		return null;
	}
}

const COMMANDS: Readonly<Record<Exclude<Need, "mac" | "oidcLibrary">, string>> = {
	docker: "docker info",
	agentBrowser: "command -v agent-browser",
	swift: "xcrun --find swiftc",
	themesCli: "command -v themes",
	reposCli: "command -v repos",
	git: "command -v git",
};

/** Whether `need` is there: a program as the person's login shell sees it, a library in its plugin's folder beside `guide`. */
export async function isHere(need: Need, guide: string): Promise<boolean> {
	if (need === "mac") {
		return process.platform === "darwin";
	}

	if (need === "oidcLibrary") {
		const folder = await folderOf("oidc", guide);

		return folder !== null && existsSync(join(folder, "node_modules"));
	}

	return runs(COMMANDS[need]);
}

async function runs(command: string): Promise<boolean> {
	return new Promise((resolve) => {
		execFile(process.env["SHELL"] ?? "/bin/sh", ["-lc", command], { timeout: CHECK_MS }, (error) => {
			resolve(error === null);
		});
	});
}

/** A new folder with a small shop in it, which the demo's agent may break. */
export async function makePractice(): Promise<string> {
	const folder = await mkdtemp(join(await realpath(tmpdir()), PRACTICE));
	await mkdir(join(folder, "old-login"));

	await writeFile(
		join(folder, "README.md"),
		"# Shop\n\nA practice folder of the Guide plugin. Nothing here is real.\n",
	);

	await writeFile(join(folder, "old-login", "login.php"), "<?php // The sign-in nobody uses anymore.\n");

	return folder;
}

/** Deletes a practice folder, and only one that `makePractice` made. */
export async function removePractice(folder: string): Promise<void> {
	if (basename(folder).startsWith(PRACTICE) && dirname(folder) === (await realpath(tmpdir()))) {
		await rm(folder, { recursive: true, force: true });
	}
}
