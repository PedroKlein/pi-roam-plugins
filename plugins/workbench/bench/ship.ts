// What is still missing before a plugin goes out: its update, its tests, its versions, its pictures and the files that
// have to name it.
import { existsSync } from "node:fs";
import { readdir, readFile } from "node:fs/promises";
import { basename, join, relative } from "node:path";
import { BACKGROUND_CONTEXT as context } from "@earendil-works/pi-roam/v1";
import { PHONE } from "@earendil-works/pi-roam/v1/testing";
import type { Check, CheckName, ShipResult, UpdateResult } from "../src/results.ts";
import { isBroken } from "../src/standing.ts";
import { greet, type Picture, show, takeLook } from "./pictures.ts";
import { type Plugin, pluginAt, withBases } from "./plugins.ts";
import { run } from "./run.ts";
import { tryUpdate } from "./update.ts";
import { fill, SCENE, signedIn, start } from "./world.ts";

const TESTS_MS = 600_000;
const SAID_MAX = 4000;
const PAGE_CODE = ["web.tsx", "src", "messages.ts"];

export interface ShipOptions {
	/** The version before this one. Undefined for a plugin that never went out. */
	readonly old: { readonly folder: string; readonly from: Omit<UpdateResult["from"], "version"> } | undefined;
	readonly folder: string;
	readonly root: string;
	readonly roam: string;
	/** Files of the repo that have to name each plugin. */
	readonly mentions: readonly string[];
	readonly step: (text: string) => void;
}

export async function whatIsMissing({ old, folder, root, roam, mentions, step }: ShipOptions): Promise<{
	readonly result: ShipResult;
	readonly pictures: readonly Picture[];
}> {
	const plugin = await pluginAt(folder);
	const before = old === undefined ? undefined : await pluginAt(old.folder);
	step("pictures");

	let beforeFailed: string | undefined;

	const [was, is] = await Promise.all([
		before === undefined
			? undefined
			: lookOf(before).catch((failure: unknown) => {
					beforeFailed = String(failure);

					return undefined;
				}),
		lookOf(plugin),
	]);

	const checks: Check[] = [];

	if (old !== undefined) {
		step("update");

		checks.push(updateCheck(await tryUpdate({ old: old.folder, folder, from: old.from, step: () => undefined })));
	}

	step("tests");
	checks.push(await testsCheck(folder, root));
	step("files");

	checks.push(
		...(await Promise.all([
			typesCheck(folder, root),
			pluginCheck(folder, roam),
			versionCheck(plugin, before?.version),
			picturesCheck(folder, root),
			...mentions.map(async (file) => mentionCheck(plugin, root, file)),
		])),
		{ name: "phone", state: is.fitsPhone ? "done" : "missing", about: [] },
	);

	return {
		result: {
			from: before?.version ?? "",
			to: plugin.version,
			...(was === undefined ? {} : { before: was.picture.shot }),
			...(beforeFailed === undefined ? {} : { beforeFailed: beforeFailed.slice(0, SAID_MAX) }),
			after: is.picture.shot,
			checks: checks.map((check) => ({ ...check, about: check.about.map((text) => text.slice(0, SAID_MAX)) })),
		},
		pictures: [...(was === undefined ? [] : [was.picture]), is.picture],
	};
}

async function lookOf(plugin: Plugin): Promise<{ readonly picture: Picture; readonly fitsPhone: boolean }> {
	const server = await start(await withBases(plugin.folder));

	try {
		const world = await fill(server, plugin, join(plugin.folder, SCENE));
		const browser = await signedIn(server, world.owner);

		try {
			const [view = { title: "", path: world.chat }] = world.views;
			await greet(browser, { origin: world.origin, path: world.chat });
			const picture = await takeLook(browser, world.origin, view, "light");
			await browser.size(PHONE);
			await show(browser, world.origin, view);

			return {
				picture,
				fitsPhone: await browser.evaluate<boolean>("document.documentElement.scrollWidth <= innerWidth"),
			};
		} finally {
			await browser.close();
		}
	} finally {
		await server.close(context);
	}
}

const updateCheck = (result: UpdateResult): Check => {
	const { errors, freshErrors, untried, kept } = result;

	if (untried !== undefined) {
		return { name: "update", state: "untried", about: [untried] };
	}

	return isBroken(result) || freshErrors.length > 0
		? { name: "update", state: "missing", about: [...errors, ...freshErrors] }
		: { name: "update", state: "done", about: kept.map(({ name, opened }) => `${name} ${String(opened)}`) };
};

async function testsCheck(folder: string, root: string): Promise<Check> {
	const tests = join(folder, "test");
	const files = existsSync(tests) ? await readdir(tests, { recursive: true }) : [];

	const mine = files
		.filter((file) => file.endsWith(".test.ts") || file.endsWith(".test.tsx"))
		.map((file) => join(tests, file));

	if (mine.length === 0) {
		return { name: "tests", state: "missing", about: [] };
	}

	const args = [
		"--disable-warning=ExperimentalWarning",
		"--import",
		"@earendil-works/pi-roam/v1/testing/register",
		"--test",
		"--test-reporter=tap",
		"--test-timeout=120000",
		// Each file may start a browser of its own.
		"--test-concurrency=2",
		...mine,
	];

	const env = { PI_ROAM_BROWSER_TESTS: "1", NODE_TEST_CONTEXT: undefined };
	const { code, output } = await run(process.execPath, args, { cwd: root, env, timeout: TESTS_MS });
	const count = (what: string) => /\d+/.exec(new RegExp(`^# ${what} \\d+`, "m").exec(output)?.[0] ?? "")?.[0] ?? "0";
	const failed = [...output.matchAll(/^\s*not ok \d+ - (.+)$/gm)].map(([, name = ""]) => name);

	return code === 0
		? { name: "tests", state: "done", about: [count("pass"), String(mine.length)] }
		: {
				name: "tests",
				state: "missing",
				about: failed.length > 0 ? [...new Set(failed)] : [output.slice(-SAID_MAX)],
			};
}

async function typesCheck(folder: string, root: string): Promise<Check> {
	const tsc = join(root, "node_modules", ".bin", "tsc");

	if (!existsSync(tsc)) {
		return { name: "types", state: "untried", about: [] };
	}

	return toCheck("types", await run(tsc, ["--noEmit", "-p", folder], { cwd: root }));
}

const pluginCheck = async (folder: string, roam: string): Promise<Check> => {
	const cli = join(roam, "node_modules", "@earendil-works", "pi-roam", "dist", "pi-roam.js");

	const { code, output } = await run(process.execPath, [cli, "plugin", "check", folder]);
	const errors = output.split("\n").flatMap((line) => /^error\s+(.+)/.exec(line)?.slice(1) ?? []);

	// Its warnings fail nothing.
	return toCheck("check", { code, output: errors.length > 0 ? errors.join("\n") : output });
};

const toCheck = (name: CheckName, { code, output }: { readonly code: number; readonly output: string }): Check =>
	code === 0 ? { name, state: "done", about: [] } : { name, state: "missing", about: [output.trim()] };

async function versionCheck({ folder, version }: Plugin, before: string | undefined): Promise<Check> {
	const read = async (file: string) => readFile(join(folder, file), "utf8").catch(() => undefined);
	const [packed, changes] = await Promise.all([read("package.json"), read("CHANGELOG.md")]);
	const wrong: string[] = [];

	if (packed !== undefined && (JSON.parse(packed) as { readonly version?: string }).version !== version) {
		wrong.push("package.json");
	}

	if (changes !== undefined && !changes.split("\n").some((line) => line.startsWith("#") && line.includes(version))) {
		wrong.push("CHANGELOG.md");
	}

	if (before === version) {
		wrong.push("plugin.json");
	}

	return {
		name: "version",
		state: wrong.length === 0 ? "done" : "missing",
		about: wrong.length === 0 ? [version] : wrong,
	};
}

/** The readme's pictures that are older than the code they show. */
async function picturesCheck(folder: string, root: string): Promise<Check> {
	const readme = await readFile(join(folder, "README.md"), "utf8").catch(() => "");

	const images = [
		...new Set(
			[...readme.matchAll(/(?:\]\(|src=")([^)"]+\.(?:webp|png|jpe?g|gif))/g)].map(([, image = ""]) => image),
		),
	];

	const local = images.filter((image) => existsSync(join(folder, image)));

	if (local.length === 0) {
		return { name: "pictures", state: "untried", about: [] };
	}

	const code = await changedAt(
		root,
		PAGE_CODE.map((file) => join(folder, file)).filter((file) => existsSync(file)),
	);

	const times = await Promise.all(local.map(async (image) => changedAt(root, [join(folder, image)])));
	const old = local.filter((_, index) => (times[index] ?? 0) < code);

	return { name: "pictures", state: old.length === 0 ? "done" : "missing", about: old };
}

/** When git last saw `files` change; now for what isn't committed. */
async function changedAt(root: string, files: readonly string[]): Promise<number> {
	const paths = files.map((file) => relative(root, file));
	const { output: open } = await run("git", ["status", "--porcelain", "--", ...paths], { cwd: root });

	if (open.trim() !== "") {
		return Number.POSITIVE_INFINITY;
	}

	return Number((await run("git", ["log", "-1", "--format=%ct", "--", ...paths], { cwd: root })).output.trim());
}

async function mentionCheck({ folder, title }: Plugin, root: string, file: string): Promise<Check> {
	const text = await readFile(join(root, file), "utf8").catch(() => "");
	const named = text.includes(title) || text.includes(basename(folder));

	return { name: "mention", state: named ? "done" : "missing", about: [file] };
}
