// A machine with two repos: `shop`, which works, and `lib`, which it reads. `repos` is a stand-in; `git` is the real one.
import { execFile } from "node:child_process";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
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
	readonly close: () => Promise<void>;
}

export async function shopMachine(): Promise<Shop> {
	const folder = await mkdtemp(join(tmpdir(), "repos-"));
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

	// The plugin runs `repos` through the login shell, whose profile would put the person's own first.
	await writeFile(join(folder, "shell"), `#!/bin/sh\nPATH="${folder}:$PATH" exec /bin/sh -c "$2"\n`, { mode: 0o755 });
	const before = process.env["SHELL"];
	process.env["SHELL"] = join(folder, "shell");

	return {
		folder,
		shop,
		lib,
		dependsOn,
		close: async () => {
			process.env["SHELL"] = before;
			await rm(folder, { recursive: true, force: true });
		},
	};
}

async function repo(folder: string, identity: string): Promise<void> {
	const git = async (...args: string[]) => run("git", ["-C", folder, ...args]);
	await git("init", "-q");
	await git("remote", "add", "origin", `https://${identity}.git`);
	await git("add", ".");
}
