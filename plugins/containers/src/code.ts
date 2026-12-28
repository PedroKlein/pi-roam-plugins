// The way of the code into a container and back: as a git bundle, so that nothing of this device is shared with it.
import type { Context } from "@earendil-works/pi-roam/v1";
import type { MachineHost } from "@earendil-works/pi-roam/v1/server/environments";
import { carried, quoted, ran, withFile } from "./shell.ts";

const WORK = "/work";
const BASE = "refs/pi/base";

/** Runs a script inside a container, from the device that has its engine. */
interface Inside {
	readonly device: MachineHost;
	readonly inside: readonly string[];
}

interface Folder {
	readonly host: MachineHost;
	readonly folder: string;
}

const script = ({ inside }: Inside, text: string, ...args: readonly string[]): string =>
	quoted([...inside, "sh", "-c", text, "sh", ...args]);

/** Where a run works in the container, once the last commit of the repository that `from` is in is there too. */
export async function bringIn(
	to: Inside,
	from: Folder | undefined,
	branch: string,
	context: Context,
): Promise<{ readonly folder: string; readonly branch: string }> {
	const [top, prefix] = from === undefined ? [undefined, ""] : await repositoryOf(from, context);

	if (from === undefined || top === undefined) {
		await ran(to.device, script(to, 'mkdir -p "$1"', WORK), context);

		return { folder: WORK, branch: "" };
	}

	const tree = `${WORK}/${top.slice(top.lastIndexOf("/") + 1)}`;
	const who = await Promise.all(["name", "email"].map(async (key) => configured(from, key, context)));

	await withFile(
		from.host,
		async (file) => {
			await ran(from.host, ["git", "bundle", "create", "--quiet", file, "HEAD"], context, { cwd: from.folder });

			await carried(
				from.host,
				file,
				to.device,
				async (own) => ran(to.device, `${script(to, "cat > /tmp/code.bundle")} < ${quoted([own])}`, context),
				context,
			);
		},
		context,
	);

	await ran(
		to.device,
		script(
			to,
			[
				'command -v git > /dev/null || { echo "The image has no git" >&2; exit 1; }',
				'mkdir -p "$1" && cd "$1" && git init -q',
				'git config user.name "$3" && git config user.email "$4"',
				`git fetch -q /tmp/code.bundle HEAD && git update-ref ${BASE} FETCH_HEAD`,
				'git checkout -q -B "$2" FETCH_HEAD && rm -f /tmp/code.bundle',
			].join(" && "),
			tree,
			branch,
			who[0] ?? "",
			who[1] ?? "",
		),
		context,
	);

	return { folder: prefix === "" ? tree : `${tree}/${prefix}`, branch };
}

/** Brings what was committed in the container into the repository `to` is in, on `branch`. Whether there was anything. */
export async function bringBack(from: Inside, to: Folder, branch: string, context: Context): Promise<boolean> {
	const [top] = await repositoryOf(to, context);

	if (top === undefined) {
		return false;
	}

	const tree = `${WORK}/${top.slice(top.lastIndexOf("/") + 1)}`;

	const count = await ran(
		from.device,
		script(
			from,
			'cd "$1" && if [ -n "$(git status --porcelain)" ]; then git add -A && git commit -qm "Left by the run without a commit"; fi && ' +
				`git rev-list --count ${BASE}..HEAD`,
			tree,
		),
		context,
	);

	if (count === "0") {
		return false;
	}

	await withFile(
		from.device,
		async (file) => {
			const bundle = script(from, `cd "$1" && git bundle create --quiet - ${BASE}..HEAD`, tree);
			await ran(from.device, `${bundle} > ${quoted([file])}`, context);
			const fetch = ["git", "fetch", "--quiet"];

			await carried(
				from.device,
				file,
				to.host,
				async (own) => ran(to.host, [...fetch, own, `HEAD:refs/heads/${branch}`], context, { cwd: to.folder }),
				context,
			);
		},
		context,
	);

	return true;
}

/** The top of the repository `folder` is in, and the way from there to it. */
async function repositoryOf(
	{ host, folder }: Folder,
	context: Context,
): Promise<readonly [string | undefined, string]> {
	try {
		const said = await ran(host, ["git", "rev-parse", "--show-toplevel", "--show-prefix"], context, { cwd: folder });
		const [top, prefix = ""] = said.split("\n");

		return [top, prefix.replace(/\/$/u, "")];
	} catch {
		return [undefined, ""];
	}
}

const configured = async ({ host, folder }: Folder, key: string, context: Context): Promise<string> =>
	ran(host, ["git", "config", `user.${key}`], context, { cwd: folder }).catch(() => `pi-${key}`);
