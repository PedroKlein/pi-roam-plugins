// The native alerts: builds the Mac helper once per version of its source, keeps it running, and speaks to it a JSON
// line at a time.
import { execFile, spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { copyFile, mkdir, mkdtemp, rename, rm, stat, writeFile } from "node:fs/promises";
import { delimiter, join } from "node:path";
import { createInterface } from "node:readline";
import { promisify } from "node:util";
import {
	arr,
	bool,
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
import type { AlertsState } from "../contract.ts";
import { HELPER_PLIST, HELPER_SWIFT } from "./helper-source.ts";

const run = promisify(execFile);

const APP = "Pi Alerts.app";

/** Where macOS keeps `lsregister`, off the usual PATH. */
const LAUNCH_SERVICES =
	"/System/Library/Frameworks/CoreServices.framework/Frameworks/LaunchServices.framework/Support";

const PI_ICON = "/Applications/Pi Roam.app/Contents/Resources/AppIcon.icns";
const BUILD_TIMEOUT_MS = 180_000;

const Alert = obj({ id: str(), title: str(), subtitle: str(), body: str(), sound: bool(), buttons: arr(str()) });

/** One notification. A later one with the same id replaces it. */
export type Alert = Static<typeof Alert>;

const Event = obj({
	kind: oneOf("ready", "denied", "shown", "failed", "opened", "pressed"),
	id: opt(str()),
	button: opt(int()),
	error: opt(str()),
});

type Event = Static<typeof Event>;

export interface Helper {
	readonly show: (alert: Alert) => void;
	readonly remove: (ids: readonly string[]) => void;
	/** `button` is the index of the pressed button, absent for a click on the alert itself. */
	readonly onPick: (listener: (id: string, button: number | undefined) => void) => void;
}

/** Runs the helper until `ctx` ends, telling `state` whether alerts can show. */
export function startHelper(cacheDir: string, state: (next: AlertsState) => void, ctx: Context): Helper {
	let pick: (id: string, button: number | undefined) => void = () => undefined;
	const waiting: string[] = [];
	let write = (line: string): void => void waiting.push(line);

	const heard = (event: Event) => {
		if (ctx.abortSignal?.aborted === true) {
			return;
		}

		if (event.kind === "ready" || event.kind === "denied") {
			state(event.kind);
		} else if (event.kind === "failed") {
			reportWarning(`away: an alert wasn't shown: ${event.error ?? "no reason given"}`, ctx);
		} else if (event.kind !== "shown" && event.id !== undefined) {
			pick(event.id, event.button);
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
			unavailable(new Error(`the helper ended (${String(signal ?? code)})`));
		});

		createInterface({ input: child.stdout }).on("line", (line) => {
			const event = eventOf(line);

			if (event !== undefined) {
				heard(event);
			}
		});
	};

	const unavailable = (error: unknown) => {
		if (ctx.abortSignal?.aborted === true) {
			return;
		}

		write = () => undefined;
		state("unavailable");
		reportWarning(`away: no alerts on this machine: ${error instanceof Error ? error.message : String(error)}`, ctx);
	};

	start().catch(unavailable);

	const send = (command: { readonly show: Alert } | { readonly remove: readonly string[] }) => {
		write(`${JSON.stringify(command)}\n`);
	};

	return {
		show: (alert) => {
			send({ show: alert });
		},
		remove: (ids) => {
			send({ remove: ids });
		},
		onPick: (listener) => {
			pick = listener;
		},
	};
}

function eventOf(line: string): Event | undefined {
	try {
		const event: unknown = JSON.parse(line);

		return checkValue(Event, event) === undefined ? (event as Event) : undefined;
	} catch {
		return undefined;
	}
}

/** The helper's executable, compiled at the first start and after each change of its source. */
async function built(cacheDir: string): Promise<string> {
	const version = createHash("sha256").update(HELPER_SWIFT).update(HELPER_PLIST).digest("hex").slice(0, 12);
	const folder = join(cacheDir, "pedroklein.away", version);
	const executable = join(folder, APP, "Contents", "MacOS", "pi-alerts");

	if (await exists(executable)) {
		return executable;
	}

	await mkdir(join(cacheDir, "pedroklein.away"), { recursive: true });
	const making = await mkdtemp(join(cacheDir, "pedroklein.away", "build-"));

	try {
		const app = join(making, APP);
		const source = join(making, "main.swift");
		await mkdir(join(app, "Contents", "MacOS"), { recursive: true });
		await mkdir(join(app, "Contents", "Resources"));
		await writeFile(source, HELPER_SWIFT);
		await writeFile(join(app, "Contents", "Info.plist"), HELPER_PLIST);

		if (await exists(PI_ICON)) {
			await copyFile(PI_ICON, join(app, "Contents", "Resources", "icon.icns"));
		}

		await run("swiftc", ["-O", source, "-o", join(app, "Contents", "MacOS", "pi-alerts")], {
			timeout: BUILD_TIMEOUT_MS,
		});

		await run("codesign", ["--force", "--sign", "-", app]);
		await rm(folder, { recursive: true, force: true });
		await rename(making, folder);

		// macOS refuses notifications to an app it doesn't know.
		await run("lsregister", ["-f", join(folder, APP)], {
			env: { ...process.env, PATH: `${process.env["PATH"] ?? ""}${delimiter}${LAUNCH_SERVICES}` },
		});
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
