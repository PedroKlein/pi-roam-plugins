// The way of the code into a box and back, as git bundles: nothing of this device is shared with a box, and what comes
// back only ever becomes a branch.
import { access, copyFile, mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, dirname, isAbsolute, join, normalize } from "node:path";
import type { Change, Making, Seen } from "../contract.ts";
import { type Name, script, WORK } from "./docker.ts";
import { run } from "./program.ts";

const FILES_SHOWN = 200;
const SLOW_SECONDS = 1800;
const WHO = { GIT_AUTHOR_NAME: "Pi", GIT_AUTHOR_EMAIL: "pi@localhost" };
const COMMITTER = { GIT_COMMITTER_NAME: "Pi", GIT_COMMITTER_EMAIL: "pi@localhost" };

/** A checkout of this device that a session works on a copy of. */
export interface Source {
	/** Its top folder. */
	readonly top: string;
	/** From there to the folder that was picked; empty for the top itself. */
	readonly below: string;
	/** Where its copy is in the box. */
	readonly tree: string;
}

const git = async (top: string, args: readonly string[], env: Readonly<Record<string, string>> = {}): Promise<string> =>
	run(["git", "-C", top, ...args], { env, seconds: SLOW_SECONDS });

const has = async (work: Promise<unknown>): Promise<boolean> =>
	work.then(
		() => true,
		() => false,
	);

/** The checkout `folder` is in; `undefined` when it is in none. */
export async function sourceOf(folder: string): Promise<Source | undefined> {
	try {
		const absolute = ["--path-format=absolute", "--git-common-dir"];
		const said = await git(folder, ["rev-parse", ...absolute, "--show-toplevel", "--show-prefix"]);
		const [common = "", top = "", below = ""] = said.split("\n");

		return { top, below: below.replace(/\/$/u, ""), tree: `${WORK}/${repoName(common)}` };
	} catch {
		return undefined;
	}
}

/** A repository's name from the folder git keeps it in, as a worktree's own folder is often named after its branch. */
const repoName = (common: string): string =>
	basename(basename(common).startsWith(".") ? dirname(common) : common, ".git");

const TAKE = `
rm -rf "$1" && mkdir -p "$1" && cd "$1" && git init -q
cat > /tmp/code.bundle
if [ -n "$3" ]; then printf '%s\\n' "$3" > .git/shallow; fi
git config user.name "$4" && git config user.email "$5"
git fetch -q /tmp/code.bundle '+refs/heads/*:refs/remotes/origin/*' "+$6:refs/sandbox/base"
rm /tmp/code.bundle
git checkout -q -B "$2" refs/sandbox/base
git reset -q --mixed refs/sandbox/base^
`;

/** Copies the last commit, the branches and the uncommitted changes of a checkout into a box, and what `also` names. */
export async function bringIn(name: Name, making: Making, source: Source): Promise<void> {
	const { top } = source;

	if (!(await has(git(top, ["rev-parse", "--verify", "--quiet", "HEAD"])))) {
		throw new Error(`${top} has no commit yet`);
	}

	const folder = await mkdtemp(join(tmpdir(), "pi-sandbox-"));
	const bundle = join(folder, "code.bundle");
	const ref = `refs/sandbox/in/${name.session}`;

	try {
		await git(top, ["update-ref", ref, await snapshot(top, folder)]);

		await git(top, ["bundle", "create", "--quiet", bundle, ref, "--branches"]).finally(async () =>
			git(top, ["update-ref", "-d", ref]),
		);

		const branch = await git(top, ["symbolic-ref", "--short", "--quiet", "HEAD"]).catch(() => "sandbox");

		const [who, email] = await Promise.all(
			["user.name", "user.email"].map(async (key) => git(top, ["config", key]).catch(() => "pi")),
		);

		const args = [source.tree, branch, await shallowOf(top), who ?? "", email ?? "", ref];
		await script(name, making, TAKE, args, { input: { file: bundle }, seconds: SLOW_SECONDS });
		await bringAlso(name, making, source, folder);
	} finally {
		await rm(folder, { recursive: true, force: true });
	}
}

/** The commits where a shallow clone ends, which a copy of it has to know too. */
async function shallowOf(top: string): Promise<string> {
	const file = await git(top, ["rev-parse", "--path-format=absolute", "--git-path", "shallow"]);

	return readFile(file, "utf8").then(
		(text) => text.trim(),
		() => "",
	);
}

/** A commit of the files as they are, on top of the last one. It uses an index of its own, so nothing changes there. */
async function snapshot(top: string, folder: string): Promise<string> {
	const index = join(folder, "index");
	const own = { GIT_INDEX_FILE: index };

	await copyFile(await git(top, ["rev-parse", "--path-format=absolute", "--git-path", "index"]), index).catch(
		() => undefined,
	);

	await git(top, ["add", "--all"], own);
	const tree = await git(top, ["write-tree"], own);

	return git(top, ["commit-tree", tree, "-p", "HEAD", "-m", "Not committed"], { ...WHO, ...COMMITTER });
}

async function bringAlso(name: Name, making: Making, source: Source, folder: string): Promise<void> {
	const inside = making.also
		.map((path) => normalize(path))
		.filter((path) => !isAbsolute(path) && !/^\.\.(?:\/|$)/u.test(path));

	const there = await Promise.all(inside.map(async (path) => has(access(join(source.top, path)))));
	const paths = inside.filter((_path, index) => there[index] === true);

	if (paths.length === 0) {
		return;
	}

	const file = join(folder, "also.tar");

	await run(["tar", "-cf", file, "-C", source.top, "--", ...paths], {
		// macOS else adds a file of its own beside each.
		env: { COPYFILE_DISABLE: "1" },
	});

	await script(name, making, 'tar -xf - -C "$1"', [source.tree], { input: { file } });
}

/** Sets `tree`, the files as they are, and `last`, a commit of those that were brought in or back last, on the one then. */
const SEE = `
cd "$1"
index=$(mktemp) && cp "$(git rev-parse --git-path index)" "$index"
export GIT_INDEX_FILE="$index"
git add --all && tree=$(git write-tree)
rm "$index" && unset GIT_INDEX_FILE
last=refs/sandbox/base
if git rev-parse --verify --quiet refs/sandbox/brought > /dev/null; then last=refs/sandbox/brought; fi
`;

const LOOK = `${SEE}
git rev-list --count "$last^..HEAD"
git -c core.quotePath=false diff --no-renames --name-status "$last" "$tree"
echo =
git -c core.quotePath=false diff --no-renames --numstat "$last" "$tree"
`;

const HOW: Readonly<Record<string, Change["how"] | undefined>> = { A: "added", D: "deleted" };

/** What a box has that wasn't brought back. */
export async function look(name: Name, making: Making, source: Source): Promise<Seen> {
	const said = await script(name, making, LOOK, [source.tree]);
	const [head = "", numbers = ""] = said.split(/^=$/mu);
	const [commits = "0", ...names] = head.trim().split("\n");

	const lines = new Map(
		numbers
			.trim()
			.split("\n")
			.map((line) => parts(line))
			.map(([added, removed, path]) => [path, { added, removed }]),
	);

	const files = names.map((line): Change => {
		const [how = "", path = ""] = line.split("\t");
		const count = lines.get(path);

		return { how: HOW[how] ?? "changed", path, added: lineCount(count?.added), removed: lineCount(count?.removed) };
	});

	return {
		commits: Number(commits),
		files: files.slice(0, FILES_SHOWN),
		more: Math.max(0, files.length - FILES_SHOWN),
	};
}

const parts = (line: string): readonly [string, string, string] => {
	const [added = "", removed = "", ...path] = line.split("\t");

	return [added, removed, path.join("\t")];
};

const lineCount = (text = "-"): number => (text === "-" ? -1 : Number(text));

/**
 * What wasn't committed comes along as one more commit, on the last such one when nothing was committed since. The changes
 * a person hadn't committed when they were brought in stay out of it: they are in the source already, and git wouldn't
 * switch to a branch that has them too.
 */
const GIVE = `${SEE}
git update-ref refs/sandbox/now "$(git commit-tree "$tree" -p HEAD -m "Not committed")"
theirs=$(mktemp) && echo "busybox's grep needs a pattern" > "$theirs"
git diff-tree -r refs/sandbox/base^ refs/sandbox/base >> "$theirs"
export GIT_INDEX_FILE="$index" && git read-tree HEAD
git diff-tree -r HEAD "$tree" | { grep -vxF -f "$theirs" || true; } |
	sed 's/^:[0-9]* \\([0-9]*\\) [0-9a-f]* \\([0-9a-f]*\\) [A-Z]/\\1 \\2/' | git update-index --index-info
own=$(git write-tree)
rm "$index" "$theirs" && unset GIT_INDEX_FILE
tip=$(git rev-parse HEAD)
if git merge-base --is-ancestor HEAD refs/sandbox/given 2> /dev/null; then tip=$(git rev-parse refs/sandbox/given); fi
if [ "$own" != "$(git rev-parse "$tip^{tree}")" ]; then tip=$(git commit-tree "$own" -p "$tip" -m "Not committed in the sandbox"); fi
git update-ref refs/sandbox/out "$tip"
since=^refs/sandbox/base^
if [ "$tip" = "$(git rev-parse refs/sandbox/base^)" ]; then since=-1; fi
git bundle create -q - refs/sandbox/out "$since"
`;

const NOTE = `
cd "$1"
git update-ref refs/sandbox/given refs/sandbox/out
git update-ref refs/sandbox/brought refs/sandbox/now
`;

/**
 * Puts what a box has on a branch of its source: `before`, the one that has the earlier work, when it still leads there,
 * else a new one named after `title`. Nothing else changes there.
 */
export async function bringBack(
	name: Name,
	making: Making,
	source: Source,
	{ title, before }: { readonly title: string; readonly before: string },
): Promise<string> {
	return withBundle(name, making, source, async (bundle) => {
		for (let count = 1; ; count++) {
			const branch =
				count === 1 && before !== "" ? before : `sandbox/${title}${count === 1 ? "" : `-${String(count)}`}`;

			const isTaken = await has(git(source.top, ["rev-parse", "--verify", "--quiet", `refs/heads/${branch}`]));

			if (isTaken && branch !== before) {
				continue;
			}

			try {
				await take(source, bundle, `refs/heads/${branch}`);
				await script(name, making, NOTE, [source.tree]);

				return branch;
			} catch (error) {
				if (!isTaken) {
					throw error;
				}
			}
		}
	});
}

/** Keeps what a box has in its source where no branch shows it, for when the box is lost. Whether there was something. */
export async function keepSafe(name: Name, making: Making, source: Source): Promise<boolean> {
	const { commits, files } = await look(name, making, source);

	if (commits === 0 && files.length === 0) {
		return false;
	}

	await withBundle(name, making, source, async (bundle) => take(source, bundle, `+refs/sandbox/kept/${name.session}`));

	return true;
}

async function withBundle<T>(
	name: Name,
	making: Making,
	source: Source,
	work: (file: string) => Promise<T>,
): Promise<T> {
	const folder = await mkdtemp(join(tmpdir(), "pi-sandbox-"));
	const file = join(folder, "work.bundle");

	try {
		await script(name, making, GIVE, [source.tree], { output: { file }, seconds: SLOW_SECONDS });

		return await work(file);
	} finally {
		await rm(folder, { recursive: true, force: true });
	}
}

async function take({ top }: Source, bundle: string, ref: string): Promise<void> {
	const quiet = ["--quiet", "--no-tags", "--no-recurse-submodules", "--no-write-fetch-head", "--no-auto-maintenance"];
	const force = ref.startsWith("+") ? "+" : "";

	await git(top, [
		"-c",
		"transfer.fsckObjects=true",
		"fetch",
		...quiet,
		bundle,
		`${force}refs/sandbox/out:${ref.replace("+", "")}`,
	]);
}
