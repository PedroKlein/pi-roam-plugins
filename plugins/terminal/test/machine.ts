// A machine with the repos of a shop: `storefront` with a second worktree, and `orders-api`. `repos` is a stand-in;
// `git` is the real one.
import { execFile } from "node:child_process";
import { mkdir, mkdtemp, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";

const run = promisify(execFile);

export const STOREFRONT = "github.com/acme/storefront";
export const ORDERS = "github.com/acme/orders-api";
export const INFRA = "github.com/acme/infra";

export interface Machine {
	readonly folder: string;
	/** On branch `main`. */
	readonly storefront: string;
	/** Another worktree of it, on branch `checkout-redesign`, with one changed file. */
	readonly redesign: string;
	readonly orders: string;
	readonly close: () => Promise<void>;
}

export async function shopMachine(): Promise<Machine> {
	// git answers with real paths, and a Mac's temporary folder is a link.
	const folder = await realpath(await mkdtemp(join(tmpdir(), "terminal-")));
	const storefront = join(folder, "storefront");
	const redesign = join(folder, "redesign");
	const orders = join(folder, "orders-api");

	await repo(storefront, STOREFRONT);
	await repo(orders, ORDERS);
	await git(storefront, "worktree", "add", "-q", "-b", "checkout-redesign", redesign);
	await writeFile(join(redesign, "cart.ts"), "export const LIMIT = 80;\n");

	const listed = [
		{ path: STOREFRONT, fullPath: storefront, worktree: storefront },
		{ path: ORDERS, fullPath: orders, worktree: orders },
	];

	await writeFile(join(folder, "repos"), `#!/bin/sh\necho '${JSON.stringify(listed)}'\n`, { mode: 0o755 });

	// A login shell that greets, as a person's may, and has `repos` first on its PATH.
	await writeFile(
		join(folder, "shell"),
		`#!/bin/sh\n[ "$1" = -lic ] && { echo "Welcome back"; PATH="${folder}:$PATH" exec /bin/sh -c "$2"; }\nexec /bin/bash --norc --noprofile\n`,
		{ mode: 0o755 },
	);

	const before = process.env["SHELL"];
	process.env["SHELL"] = join(folder, "shell");

	return {
		folder,
		storefront,
		redesign,
		orders,
		close: async () => {
			process.env["SHELL"] = before;
			await rm(folder, { recursive: true, force: true });
		},
	};
}

async function repo(folder: string, identity: string): Promise<void> {
	await mkdir(folder);
	await writeFile(join(folder, "cart.ts"), "export const LIMIT = 50;\n");
	await git(folder, "init", "-q", "-b", "main");
	await git(folder, "remote", "add", "origin", `git@${identity.replace("/", ":")}.git`);
	await git(folder, "add", ".");
	await git(folder, "commit", "-qm", "feat: a cart");
}

async function git(folder: string, ...args: readonly string[]): Promise<void> {
	const as = ["-c", "user.name=Shop", "-c", "user.email=shop@example.com", "-c", "commit.gpgsign=false"];
	await run("git", ["-C", folder, ...as, ...args]);
}
