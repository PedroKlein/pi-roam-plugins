// The Mac app: builds it once per version of its source, keeps it running, and speaks to it a JSON line at a time.
import { execFile, spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { copyFile, mkdir, mkdtemp, rename, rm, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { promisify } from "node:util";
import {
	arr,
	type Context,
	checkValue,
	int,
	obj,
	oneOf,
	opt,
	reportWarning,
	type Static,
	str,
} from "@earendil-works/pi-roam/v1";
import { MAC_PLIST, MAC_SWIFT } from "./mac-source.ts";

const run = promisify(execFile);

const APP = "Pi Send Work.app";
const FOLDER = "pedroklein.send-work";
const PI_ICON = "/Applications/Pi Roam.app/Contents/Resources/AppIcon.icns";
const BUILD_TIMEOUT_MS = 180_000;

/** Somewhere work can go, in words. */
export interface MacPlace {
	/** The destination as JSON: what the app names it by. */
	readonly key: string;
	readonly kind: "place" | "session" | "temporary";
	readonly name: string;
	readonly detail: string;
	readonly means: string;
	readonly why: string;
	/** Shown before anything is searched for. */
	readonly first: boolean;
}

/** All it can be told, one in each command. */
export interface MacTold {
	readonly config: {
		/** Carbon's key code and modifiers. */
		readonly shortcut?: { readonly code: number; readonly modifiers: number };
		readonly language: string;
	};
	readonly places: readonly MacPlace[];
	readonly found: {
		readonly text: string;
		readonly sure: boolean;
		readonly options: readonly MacPlace[];
		readonly problem: string;
	};
	readonly sent: {
		readonly id: string;
		readonly state: string;
		readonly place?: MacPlace;
		readonly options: readonly MacPlace[];
		readonly fresh: boolean;
		readonly problem: string;
		/** When a temporary session goes, in words. */
		readonly ends: string;
	};
	readonly answer: { readonly id: string; readonly text: string; readonly problem: string };
	readonly undone: { readonly id: string; readonly text: string };
	/** The id of a page's dictation. */
	readonly talk: string;
	readonly hush: string;
}

export type MacCommand = { [K in keyof MacTold]: Pick<MacTold, K> }[keyof MacTold];

const MacEvent = obj({
	kind: oneOf(
		"ready",
		"shortcut",
		"opened",
		"typed",
		"send",
		"move",
		"undo",
		"more",
		"open",
		"heard",
		"ended",
		"failed",
	),
	id: opt(str()),
	text: opt(str()),
	to: opt(str()),
	live: opt(str()),
	level: opt(int()),
	error: opt(str()),
	languages: opt(arr(str())),
});

export type MacEvent = Static<typeof MacEvent>;

/** Runs the app until `ctx` ends. `gone` hears once that it can't run, or stopped; the answer tells it things. */
export function startMacApp(
	cacheDir: string,
	heard: (event: MacEvent) => void,
	gone: () => void,
	ctx: Context,
): (command: MacCommand) => void {
	const waiting: string[] = [];
	let write = (line: string): void => void waiting.push(line);

	const unavailable = (error: unknown) => {
		if (ctx.abortSignal?.aborted === true) {
			return;
		}

		write = () => undefined;
		gone();

		// Without a compiler, as on Linux, there is nothing to warn about.
		if ((error as { code?: unknown }).code !== "ENOENT") {
			reportWarning(`send-work: no box on this Mac: ${error instanceof Error ? error.message : String(error)}`, ctx);
		}
	};

	const start = async () => {
		const child = spawn(await built(cacheDir), { stdio: ["pipe", "pipe", "ignore"] });

		const stop = () => {
			child.stdin.end();
		};

		child.stdin.on("error", () => undefined);
		ctx.abortSignal?.addEventListener("abort", stop, { once: true });

		if (ctx.abortSignal?.aborted === true) {
			stop();
		}

		child.once("spawn", () => {
			write = (line) => void child.stdin.write(line);
			waiting.splice(0).forEach(write);
		});

		child.once("error", unavailable);

		child.once("exit", (code, signal) => {
			ctx.abortSignal?.removeEventListener("abort", stop);
			unavailable(new Error(`the app ended (${String(signal ?? code)})`));
		});

		createInterface({ input: child.stdout }).on("line", (line) => {
			const event = eventOf(line);

			if (event !== undefined && ctx.abortSignal?.aborted !== true) {
				heard(event);
			}
		});
	};

	start().catch(unavailable);

	return (command) => {
		write(`${JSON.stringify(command)}\n`);
	};
}

function eventOf(line: string): MacEvent | undefined {
	try {
		const event: unknown = JSON.parse(line);

		return checkValue(MacEvent, event) === undefined ? (event as MacEvent) : undefined;
	} catch {
		return undefined;
	}
}

/** The app's executable, compiled at the first start and after each change of its source. */
async function built(cacheDir: string): Promise<string> {
	const version = createHash("sha256").update(MAC_SWIFT).update(MAC_PLIST).digest("hex").slice(0, 12);
	const folder = join(cacheDir, FOLDER, version);
	const executable = join(folder, APP, "Contents", "MacOS", "pi-send-work");

	if (await exists(executable)) {
		return executable;
	}

	await mkdir(join(cacheDir, FOLDER), { recursive: true });
	const making = await mkdtemp(join(cacheDir, FOLDER, "build-"));

	try {
		const app = join(making, APP);
		const source = join(making, "main.swift");
		await mkdir(join(app, "Contents", "MacOS"), { recursive: true });
		await mkdir(join(app, "Contents", "Resources"));
		await writeFile(source, MAC_SWIFT);
		await writeFile(join(app, "Contents", "Info.plist"), MAC_PLIST);

		if (await exists(PI_ICON)) {
			await copyFile(PI_ICON, join(app, "Contents", "Resources", "icon.icns"));
		}

		const out = join(app, "Contents", "MacOS", "pi-send-work");
		await run("swiftc", ["-O", "-swift-version", "5", source, "-o", out], { timeout: BUILD_TIMEOUT_MS });
		await run("codesign", ["--force", "--sign", "-", app]);
		await rm(folder, { recursive: true, force: true });
		await rename(making, folder);
	} catch (error) {
		await rm(making, { recursive: true, force: true });
		throw error;
	}

	return executable;
}

async function exists(path: string): Promise<boolean> {
	return stat(path).then(
		() => true,
		() => false,
	);
}
