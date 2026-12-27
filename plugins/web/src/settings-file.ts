// Settings kept in a file on Pi's machine: read again before they are used and while someone looks at them, and written
// when they change in Roam. One reader or writer at a time per thing, so neither undoes the other. Server code only.
import { watch } from "node:fs";
import { mkdir, readFile, realpath, rename, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { basename, dirname, isAbsolute, join } from "node:path";
import { type Ctx, invalid, type PiRoamPrincipal } from "@earendil-works/pi-roam/v1";
import type { Settings, SettingsFile } from "../contract.ts";
import { messages } from "../messages.ts";
import { fileText, type ParsedFile, parseFile } from "./settings.ts";

type RootCtx = Ctx<PiRoamPrincipal>;

/** Where a thing keeps its settings, and the file they are in. */
export interface Held {
	readonly thing: string;
	readonly settings: () => Settings;
	readonly file: () => SettingsFile;
	readonly keep: (settings: Settings, file: SettingsFile, ctx: RootCtx) => Promise<void>;
}

/** How long a file must be left alone before it is read: one `git pull` changes it more than once. */
const SETTLE_MS = 100;

const NO_FILE: SettingsFile = { path: "", problem: "", unknown: [] };

const busy = new Map<string, Promise<unknown>>();

async function inTurn<T>({ thing }: Held, work: () => Promise<T>): Promise<T> {
	const turn = (busy.get(thing) ?? Promise.resolve()).then(work, work);
	busy.set(thing, turn);

	return turn;
}

/** Changes the settings, and the file they are kept in. */
export async function changeSettings(held: Held, change: (now: Settings) => Settings, ctx: RootCtx): Promise<null> {
	return inTurn(held, async () => {
		const { path } = held.file();

		if (path === "") {
			await held.keep(change(held.settings()), NO_FILE, ctx);

			return null;
		}

		const before = await readSettings(path).catch((error: unknown) => {
			throw unusable(error);
		});

		await write(held, path, change(before.settings), before, ctx);

		return null;
	});
}

/** Keeps the settings in the file at `typed`: what it holds, or a new file with them as they are. `""`: in Roam alone. */
export async function keepIn(held: Held, typed: string, ctx: RootCtx): Promise<null> {
	return inTurn(held, async () => {
		if (typed === "") {
			await held.keep(held.settings(), NO_FILE, ctx);

			return null;
		}

		const path = fullPath(typed);

		if (path === undefined) {
			throw invalid("args", `web: ${typed} is not a full path to a .json file`, {
				message: messages.message("notAPath"),
			});
		}

		const before = await readSettings(path).catch((error: unknown) => {
			if (error instanceof Error && "code" in error && error.code === "ENOENT") {
				return undefined;
			}

			throw unusable(error);
		});

		if (before === undefined) {
			await write(held, shortPath(path), held.settings(), undefined, ctx);
		} else {
			await held.keep(before.settings, fileOf(shortPath(path), before), ctx);
		}

		return null;
	});
}

/** Reads the file again, if there is one; the settings stay when it can't be used. */
export async function readAgain(held: Held, ctx: RootCtx): Promise<void> {
	const { path } = held.file();

	if (path === "") {
		return;
	}

	await inTurn(held, async () => {
		if (held.file().path !== path) {
			return;
		}

		try {
			const now = await readSettings(path);
			await held.keep(now.settings, fileOf(path, now), ctx);
		} catch (error) {
			ctx.abortSignal?.throwIfAborted();
			await held.keep(held.settings(), { ...held.file(), problem: reasonOf(error) }, ctx);
		}
	});
}

/** Calls `changed` after each change of the file at `path`, until what it answers is called. */
export async function watchFile(path: string, changed: () => void): Promise<() => void> {
	const real = await realFile(path);
	let settling: NodeJS.Timeout | undefined;

	try {
		const watcher = watch(dirname(real), (_event, name) => {
			if (name === basename(real)) {
				clearTimeout(settling);
				settling = setTimeout(changed, SETTLE_MS);
			}
		});

		// Its folder is gone: the file is still read before each use.
		watcher.on("error", () => {
			watcher.close();
		});

		return () => {
			clearTimeout(settling);
			watcher.close();
		};
	} catch {
		return () => undefined;
	}
}

async function write(
	held: Held,
	path: string,
	settings: Settings,
	before: (ParsedFile & { readonly text: string }) | undefined,
	ctx: RootCtx,
): Promise<void> {
	const text = fileText(settings, before);

	if (text !== before?.text) {
		await replaceFile(path, text).catch((error: unknown) => {
			throw unusable(error);
		});
	}

	await held.keep(settings, { path, problem: "", unknown: [...(before?.unknown ?? [])] }, ctx);
}

const fileOf = (path: string, { unknown }: ParsedFile): SettingsFile => ({ path, problem: "", unknown: [...unknown] });

async function readSettings(path: string): Promise<ParsedFile & { readonly text: string }> {
	const text = await readFile(onDisk(path), "utf8");

	return { ...parseFile(text), text };
}

/** Replaces the file whole, so nobody reads half of it; a link stays a link. */
async function replaceFile(path: string, text: string): Promise<void> {
	const real = await realFile(path);
	const next = join(dirname(real), `.${basename(real)}.${String(process.pid)}`);
	await mkdir(dirname(real), { recursive: true });
	await writeFile(next, text);
	await rename(next, real);
}

const realFile = async (path: string): Promise<string> => realpath(onDisk(path)).catch(() => onDisk(path));

const onDisk = (path: string): string => (path.startsWith("~/") ? join(homedir(), path.slice(2)) : path);

/** `path` as a person writes it, which also stays true on another machine. */
const shortPath = (path: string): string =>
	path.startsWith(`${homedir()}/`) ? `~${path.slice(homedir().length)}` : path;

function fullPath(typed: string): string | undefined {
	const path = onDisk(typed);

	return isAbsolute(path) && path.endsWith(".json") ? path : undefined;
}

function unusable(error: unknown): Error {
	const reason = reasonOf(error);

	return invalid("args", `web: ${reason}`, { message: messages.message("fileRefused", reason) });
}

const reasonOf = (error: unknown): string => (error instanceof Error ? error.message : String(error));
