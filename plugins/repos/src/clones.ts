// Repos cloned on the machine a session works on, for one the server can't read, such as a sandbox. Worker code only.
import type { chord, ExecutionEnv } from "@earendil-works/pi-roam/v1/worker";
import type { Found, Read } from "../contract.ts";
import { foundIn, searchArgs } from "./found.ts";
import { identityOf } from "./identity.ts";
import { nameInPackageJson } from "./versions.ts";

type Context = Parameters<typeof chord>[1];
type Versioned = Pick<Read, "repo" | "version">;

const FETCH_SECONDS = 600;
const GIT_SECONDS = 30;

interface GitAnswer {
	readonly ok: boolean;
	readonly out: string;
	readonly error: string;
}

/** The clones under way: a script may search a new repo several times at once. */
const fetching = new Map<string, Promise<GitAnswer>>();

/** A checkout on that machine, with the repos cloned for it. */
export interface Clones {
	/** The repo it is a checkout of. */
	readonly by: string;
	/** Where `read` is; `""` when it isn't cloned yet. */
	readonly pathOf: (read: Versioned, context: Context) => Promise<string>;
	/** Clones `read` unless it is there; answers its folder and the tag or commit found. */
	readonly get: (read: Versioned, context: Context) => Promise<{ readonly path: string; readonly version?: string }>;
	readonly packageName: (path: string, context: Context) => Promise<string | undefined>;
	readonly search: (path: string, text: string, context: Context) => Promise<Omit<Found, "path">>;
}

/** What is cloned for the checkout at `folder`; `undefined` when it is none. */
export async function clonesFor(env: ExecutionEnv, folder: string, context: Context): Promise<Clones | undefined> {
	const [origin, common] = await Promise.all([
		git(env, folder, ["remote", "get-url", "origin"], context),
		git(env, folder, ["rev-parse", "--path-format=absolute", "--git-common-dir"], context),
	]);

	const by = origin.ok ? identityOf(origin.out) : undefined;

	if (by === undefined || !common.ok) {
		return undefined;
	}

	// In `.git` they go with the checkout and never show up in its status or its searches.
	const root = `${common.out.trim()}/repos`;

	// One folder name without a slash: neither a repo nor a version can point out of `root`.
	const folderOf = ({ repo, version = "HEAD" }: Versioned): string =>
		`${root}/${`${repo}@${version}`.replaceAll("/", "_")}`;

	const pathOf: Clones["pathOf"] = async (read, ctx) => {
		const path = folderOf(read);
		const head = await git(env, folder, [`--git-dir=${path}/.git`, "rev-parse", "--verify", "-q", "HEAD"], ctx);

		return head.ok ? path : "";
	};

	const fetch = async (read: Versioned, path: string, ctx: Context): Promise<GitAnswer> => {
		const from = `https://${read.repo}.git`;

		for (const step of [
			["init", "-q", path],
			["-C", path, "fetch", "-q", "--depth=1", from, read.version ?? "HEAD"],
			["-C", path, "checkout", "-q", "--detach", "FETCH_HEAD"],
		]) {
			const done = await git(env, folder, step, ctx, FETCH_SECONDS);

			if (!done.ok) {
				return done;
			}
		}

		return { ok: true, out: path, error: "" };
	};

	const fetched = async (read: Versioned, ctx: Context): Promise<GitAnswer> => {
		const path = folderOf(read);
		const key = `${env.id} ${path}`;
		const running = fetching.get(key) ?? fetch(read, path, ctx).finally(() => fetching.delete(key));
		fetching.set(key, running);

		return running;
	};

	return {
		by,
		pathOf,
		get: async ({ repo, version }, ctx) => {
			const versions = version !== undefined && /^\d+\./.test(version) ? [`v${version}`, version] : [version];
			let error = "";

			for (const each of versions) {
				const read = { repo, ...(each !== undefined && { version: each }) };
				const there = await pathOf(read, ctx);
				const got = there === "" ? await fetched(read, ctx) : { ok: true, out: there, error: "" };

				if (got.ok) {
					return { path: got.out, ...(each !== undefined && { version: each }) };
				}

				error = got.error;
			}

			throw new Error(`Can't get ${repo}${version === undefined ? "" : ` at ${version}`}: ${error}`);
		},
		packageName: async (path, ctx) => {
			const text = await env.readTextFile(`${path}/package.json`, ctx);

			return text.ok ? nameInPackageJson(text.value) : undefined;
		},
		search: async (path, text, ctx) => {
			const found = await git(env, path, searchArgs(text), ctx);

			if (!found.ok && found.error !== "") {
				throw new Error(found.error);
			}

			return foundIn(found.out);
		},
	};
}

async function git(
	env: ExecutionEnv,
	folder: string,
	args: readonly string[],
	context: Context,
	timeout = GIT_SECONDS,
): Promise<GitAnswer> {
	let out = "";
	let error = "";

	const ran = await env.exec(
		["git", ...args],
		{
			cwd: folder,
			env: { GIT_TERMINAL_PROMPT: "0" },
			timeout,
			onOutput: (text, _context, { stream }) => {
				if (stream === "stdout") {
					out += text;
				} else {
					error += text;
				}
			},
		},
		context,
	);

	return ran.ok
		? { ok: ran.value.exitCode === 0, out, error: error.trim() }
		: { ok: false, out, error: ran.error.message };
}
