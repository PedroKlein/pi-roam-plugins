// A machine with two repos: `shop`, which works, and `lib`, which it reads. `repos` is a stand-in; `git` is the real one.
import { execFile } from "node:child_process";
import { appendFile, cp, mkdir, mkdtemp, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";

const run = promisify(execFile);

export const SHOP = "github.com/acme/shop";
export const LIB = "github.com/acme/lib";

export interface Shop {
	readonly folder: string;
	/** The working copy of `shop`. */
	readonly shop: string;
	/** Where `lib` is at a version. */
	readonly lib: (version: string) => string;
	readonly dependsOn: (version: string) => Promise<void>;
	/** Commits everything in a working copy. */
	readonly commit: (folder: string) => Promise<void>;
	/** Another working copy of `shop`, on a branch of its own. */
	readonly branch: (name: string) => Promise<string>;
	/** Serves `lib` with tags at its address, for a `git` that clones it. */
	readonly serve: () => Promise<void>;
	/** Makes a repo public, as `gh` tells it: it finds no other. */
	readonly publish: (repo: string) => Promise<void>;
	readonly close: () => Promise<void>;
}

export async function shopMachine(): Promise<Shop> {
	// git answers with real paths, and a Mac's temporary folder is a link.
	const folder = await realpath(await mkdtemp(join(tmpdir(), "repos-")));
	const shop = join(folder, "shop");
	const lib = (version: string): string => join(folder, `lib-v${version}`);

	const dependsOn = async (version: string): Promise<void> =>
		writeFile(join(shop, "package.json"), JSON.stringify({ name: "shop", dependencies: { "@acme/lib": version } }));

	await mkdir(shop);
	await dependsOn("1.2.0");
	await repo(shop, SHOP);

	for (const version of ["1.2.0", "1.3.0"]) {
		await mkdir(lib(version));
		await writeFile(join(lib(version), "package.json"), JSON.stringify({ name: "@acme/lib", version }));

		await writeFile(
			join(lib(version), "cart.ts"),
			`export const LIMIT = 50;\nexport const VERSION = "${version}";\n`,
		);

		await repo(lib(version), LIB);
	}

	const entry = (path: string, at: string, version: string): string =>
		JSON.stringify({ path, fullPath: at, worktree: at, ...(version !== "" && { version }) });

	await writeFile(
		join(folder, "repos"),
		`#!/bin/sh
case "$*" in
  "list --json") echo '[${entry(SHOP, shop, "")}]' ;;
  "resolve ${LIB} --clone --at 1.2.0 --json") echo '${entry(LIB, lib("1.2.0"), "v1.2.0")}' ;;
  "resolve ${LIB} --clone --at 1.3.0 --json") echo '${entry(LIB, lib("1.3.0"), "v1.3.0")}' ;;
  "resolve ${LIB} --clone --at v1.2.0 --json") echo '${entry(LIB, lib("1.2.0"), "v1.2.0")}' ;;
  *) echo '{"error": "${LIB} has no such version"}'; exit 3 ;;
esac
`,
		{ mode: 0o755 },
	);

	await writeFile(
		join(folder, "gh"),
		`#!/bin/sh
grep -qx "$4" "${folder}/public" 2>/dev/null && echo public && exit 0
echo "gh: Not Found (HTTP 404)" >&2; exit 1
`,
		{ mode: 0o755 },
	);

	// The plugin runs `repos` and `gh` through the login shell, whose profile would put the person's own first.
	await writeFile(join(folder, "shell"), `#!/bin/sh\nPATH="${folder}:$PATH" exec /bin/sh -c "$2"\n`, { mode: 0o755 });
	const before = process.env["SHELL"];
	process.env["SHELL"] = join(folder, "shell");

	return {
		folder,
		shop,
		lib,
		dependsOn,
		commit: async (at) => {
			await git(at, "add", ".");
			await git(at, "commit", "-qm", "All of it");
		},
		branch: async (name) => {
			const at = join(folder, name);
			await git(shop, "worktree", "add", "-q", "-b", name, at);

			return at;
		},
		serve: async () => {
			const served = join(folder, "served");
			await mkdir(served);
			await repo(served, LIB);

			for (const version of ["1.2.0", "1.3.0"]) {
				await cp(join(lib(version), "cart.ts"), join(served, "cart.ts"));
				await cp(join(lib(version), "package.json"), join(served, "package.json"));
				await git(served, "add", ".");
				await git(served, "commit", "-qm", version);
				await git(served, "tag", `v${version}`);
			}

			process.env["GIT_CONFIG_COUNT"] = "1";
			process.env["GIT_CONFIG_KEY_0"] = `url.file://${served}.insteadOf`;
			process.env["GIT_CONFIG_VALUE_0"] = `https://${LIB}.git`;
		},
		publish: async (which) => appendFile(join(folder, "public"), `${which.replace("github.com", "repos")}\n`),
		close: async () => {
			process.env["SHELL"] = before;
			delete process.env["GIT_CONFIG_COUNT"];
			await rm(folder, { recursive: true, force: true });
		},
	};
}

async function repo(folder: string, identity: string): Promise<void> {
	await git(folder, "init", "-q");
	await git(folder, "remote", "add", "origin", `https://${identity}.git`);
	await git(folder, "add", ".");
}

async function git(folder: string, ...args: readonly string[]): Promise<void> {
	const as = ["-c", "user.name=Shop", "-c", "user.email=shop@example.com", "-c", "commit.gpgsign=false"];
	await run("git", ["-C", folder, ...as, ...args]);
}
