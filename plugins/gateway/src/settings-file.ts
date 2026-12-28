// A gateway kept in a file on Pi's machine: the file is read again whenever it changes, and a change made in Roam is
// written to it. One reader or writer at a time per gateway, so neither undoes the other. Server code only.
import { readFile, realpath, rename, stat, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { basename, dirname, isAbsolute, join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import {
	arr,
	type Context,
	type Ctx,
	invalid,
	obj,
	type PiRoamPrincipal,
	reportWarning,
	str,
	until,
	type WorkspaceId,
	withAbortSignal,
	withCancel,
} from "@earendil-works/pi-roam/v1";
import { ProviderId, SessionModels } from "@earendil-works/pi-roam/v1/providers";
import { type ServerRuntime, Things } from "@earendil-works/pi-roam/v1/server";
import { type GatewayId, GatewayKind, type Setup } from "../contract.ts";
import { messages } from "../messages.ts";
import { gatewayPlugin } from "../plugin.ts";
import type { SetupValue } from "./offered.ts";
import { type FileSetup, fileText, fromFile, namesIn, parseFile, toFile } from "./setup-file.ts";

/**
 * A gateway's file: its path as it was typed (`""`: none), the workspace its providers are looked up in, the provider each name in it
 * stood for last, the names nobody here has, and why it can't be used now (`""`: it can).
 */
export const FileValue = gatewayPlugin.thingValue(GatewayKind, "file", {
	version: 1,
	schema: obj({
		path: str(),
		workspace: str<WorkspaceId>(),
		names: arr(obj({ provider: ProviderId, name: str() })),
		missing: arr(str()),
		problem: str(),
	}),
	empty: { path: "", workspace: "" as WorkspaceId, names: [], missing: [], problem: "" },
});

interface Before {
	readonly file: FileSetup;
	readonly text: string;
}

interface Names {
	readonly idOf: (name: string) => ProviderId | undefined;
	readonly nameOf: (provider: ProviderId) => string;
}

type RootCtx = Ctx<PiRoamPrincipal>;
type Change = (setup: Setup) => Setup;

interface Held {
	readonly gateway: GatewayId;
	readonly setup: ReturnType<typeof SetupValue.at>;
	readonly file: ReturnType<typeof FileValue.at>;
	readonly host: () => ServerRuntime["host"];
}

interface HeldByCaller extends Held {
	/** Refuses a caller who may not use This device, where the file is. */
	readonly checkDevice: (ctx: RootCtx) => Promise<void>;
}

/** How often the file is looked at. `fs.watch` isn't enough: macOS loses changes, and a link can point elsewhere. */
const LOOK_MS = 1000;

/** How long to wait for every provider to be listed. */
const LIST_MS = 2000;

const busy = new Map<GatewayId, Promise<unknown>>();

async function inTurn<T>(gateway: GatewayId, work: () => Promise<T>): Promise<T> {
	const turn = (busy.get(gateway) ?? Promise.resolve()).then(work, work);
	busy.set(gateway, turn);

	return turn;
}

/** Changes the setup, and the file it is kept in. */
export async function changeSetup(held: HeldByCaller, change: Change, ctx: RootCtx): Promise<null> {
	return inTurn(held.gateway, async () => {
		const { path, workspace } = held.file.value.value;

		if (path === "") {
			await held.setup.update(change, ctx);

			return null;
		}

		return held.host().root(async (root) => {
			const before = await readSetup(path).catch((error: unknown) => {
				throw unusable(error);
			});

			const names = await namesFor(held, workspace, root);
			const now = fromFile(before.file, names.idOf);
			const next = change({ ...now.setup, pinned: held.setup.value.value.pinned });
			await write(held, path, workspace, next, names, { ...before, missing: now.missing }, root);

			return null;
		}, ctx);
	});
}

/** Keeps the gateway in the file at `path`: what the file holds, or a new file with the setup as it is. */
export async function keepIn(held: HeldByCaller, typed: string, workspace: WorkspaceId, ctx: RootCtx): Promise<null> {
	return inTurn(held.gateway, async () => {
		if (typed === "") {
			await held.file.update((now) => ({ ...now, path: "", missing: [], problem: "" }), ctx);

			return null;
		}

		const path = typed.trim();
		fullPath(path);

		return held.host().root(async (root) => {
			await held.checkDevice(root);

			const before = await readSetup(path).catch((error: unknown) => {
				if (isMissing(error)) {
					return undefined;
				}

				throw unusable(error);
			});

			const names = await namesFor(held, workspace, root);

			if (before === undefined) {
				await write(held, path, workspace, held.setup.value.value, names, undefined, root);
			} else {
				await adopt(held, path, workspace, before.file, names, root);
			}

			return null;
		}, ctx);
	});
}

/** Reads the file again, if there is one; what is wrong with it is kept with it, and the setup stays. */
export async function readAgain(held: Held, ctx: Context): Promise<void> {
	await inTurn(held.gateway, async () => {
		const { path, workspace } = held.file.value.value;

		if (path === "") {
			return;
		}

		await held.host().root(async (root) => {
			try {
				const { file } = await readSetup(path);
				await adopt(held, path, workspace, file, await namesFor(held, workspace, root), root);
			} catch (error) {
				root.abortSignal?.throwIfAborted();
				await held.file.update((now) => ({ ...now, problem: reasonOf(error) }), root);
			}
		}, ctx);
	});
}

/** Follows the gateway's file until `context` ends; `changed` answers at the next change of which file that is. */
export async function followFile(held: Held, changed: () => Promise<unknown>, context: Context): Promise<void> {
	const ended = endOf(context);
	const over = () => context.abortSignal?.aborted === true;

	while (!over()) {
		const { path, workspace } = held.file.value.value;
		const { context: here, cancel } = withCancel(context);
		const following = path === "" ? undefined : followOne(held, path, workspace, here);

		while (held.file.value.value.path === path && !over()) {
			await Promise.race([changed(), ended]);
		}

		cancel();
		await following;
	}
}

/** Reads the file at `path` at each change of it, and of the providers its names may mean. */
async function followOne(held: Held, path: string, workspace: WorkspaceId, context: Context): Promise<void> {
	const again = async () => readAgain(held, context);

	await Promise.all([
		held.host().root(async (root) => {
			const models = await root.get(SessionModels, { workspace, agents: "new" });
			const listed = await models.listed.watch(root);
			listed.start(async (call) => (call.kind === "value" ? again() : undefined));
			await endOf(root);
			await listed.stop();
		}, context),
		followChanges(path, again, context),
	]).catch((error: unknown) => {
		if (context.abortSignal?.aborted !== true) {
			reportWarning(`gateway: not following ${path}: ${reasonOf(error)}`, context);
		}
	});
}

async function endOf({ abortSignal }: Context): Promise<void> {
	await new Promise<void>((ended) => {
		if (abortSignal?.aborted === true) {
			ended();
		} else {
			abortSignal?.addEventListener(
				"abort",
				() => {
					ended();
				},
				{ once: true },
			);
		}
	});
}

async function followChanges(path: string, changed: () => Promise<void>, context: Context): Promise<void> {
	let read: string | undefined;

	while (context.abortSignal?.aborted !== true) {
		const now = await stampOf(path);

		if (now !== read) {
			read = now;
			await changed();
		}

		await sleep(LOOK_MS, undefined, { signal: context.abortSignal });
	}
}

/** Differs after each change of the file at `path`; `""` while it can't be reached. */
async function stampOf(path: string): Promise<string> {
	return stat(fullPath(path)).then(
		({ dev, ino, size, mtimeMs, ctimeMs }) => [dev, ino, size, mtimeMs, ctimeMs].join(" "),
		() => "",
	);
}

/** What the names in the file mean here: a provider's name now, else the provider that had it last. */
async function namesFor(held: Held, workspace: WorkspaceId, ctx: RootCtx): Promise<Names> {
	const models = await ctx.get(SessionModels, { workspace, agents: "new" });

	// The list fills as providers answer. One that never does must not hold up the file: its last name still stands for it.
	await until(models.complete, (complete) => complete, withAbortSignal(AbortSignal.timeout(LIST_MS), ctx)).catch(
		() => {
			ctx.abortSignal?.throwIfAborted();
		},
	);

	const listed = await models.listed.watch(ctx);
	const now = listed.value.rows.filter(({ provider }) => provider !== (held.gateway as string));
	await listed.stop();
	const things = await ctx.get(Things, {});
	const last: { readonly provider: ProviderId; readonly name: string }[] = [];

	for (const row of held.file.value.value.names) {
		if ((await things.kindOf({ thing: row.provider }, ctx)) !== null) {
			last.push(row);
		}
	}

	const unlisted = new Map<ProviderId, string>();

	for (const { provider } of held.setup.value.value.providers) {
		unlisted.set(provider, (await things.nameOf({ thing: provider }, ctx)) ?? provider);
	}

	const idOf = (name: string) => [...now, ...last].find((row) => row.name === name)?.provider;

	return {
		idOf,
		nameOf: (provider) => {
			const kept = last.find((row) => row.provider === provider)?.name;

			return kept !== undefined && idOf(kept) === provider
				? kept
				: (now.find((row) => row.provider === provider)?.name ?? unlisted.get(provider) ?? provider);
		},
	};
}

/** Takes `file` as the gateway's setup; the pin stays while its provider does. */
async function adopt(
	held: Held,
	path: string,
	workspace: WorkspaceId,
	file: FileSetup,
	{ idOf }: Names,
	ctx: RootCtx,
): Promise<void> {
	const { setup, missing } = fromFile(file, idOf);
	const { pinned } = held.setup.value.value;
	const kept = setup.providers.some(({ provider }) => provider === pinned) ? pinned : null;

	const names = namesIn(file).flatMap((name) => {
		const provider = idOf(name);

		return provider === undefined ? [] : [{ provider, name }];
	});

	await putSetup(held, { ...setup, pinned: kept }, ctx);
	await putFile(held, { path, workspace, names, missing: [...missing], problem: "" }, ctx);
}

/** Makes `setup` the gateway's, and the file's at `path`. */
async function write(
	held: HeldByCaller,
	path: string,
	workspace: WorkspaceId,
	setup: Setup,
	{ nameOf }: Names,
	before: (Before & { readonly missing: readonly string[] }) | undefined,
	ctx: RootCtx,
): Promise<void> {
	const names = setup.providers.map(({ provider }) => ({ provider, name: nameOf(provider) }));
	const taken = new Set(before?.missing);

	for (const { name } of names) {
		if (taken.has(name)) {
			throw invalid("args", `gateway: two providers are called ${name}`, {
				message: messages.message("sameName", name),
			});
		}

		taken.add(name);
	}

	const file = toFile(setup, nameOf, before);

	if (before === undefined || JSON.stringify(file) !== JSON.stringify(before.file)) {
		await held.checkDevice(ctx);

		await replaceFile(path, fileText(file, before?.text)).catch((error: unknown) => {
			throw unusable(error);
		});
	}

	await putSetup(held, setup, ctx);
	await putFile(held, { path, workspace, names, missing: [...(before?.missing ?? [])], problem: "" }, ctx);
}

async function putSetup(held: Held, setup: Setup, ctx: RootCtx): Promise<void> {
	if (JSON.stringify(setup) !== JSON.stringify(held.setup.value.value)) {
		await held.setup.update(() => setup, ctx);
	}
}

async function putFile(held: Held, file: Held["file"]["value"]["value"], ctx: RootCtx): Promise<void> {
	if (JSON.stringify(file) !== JSON.stringify(held.file.value.value)) {
		await held.file.update(() => file, ctx);
	}
}

async function readSetup(path: string): Promise<Before> {
	const text = await readFile(fullPath(path), "utf8");

	return { file: parseFile(text), text };
}

/** The file at `path`, past any link to it. */
async function realFile(path: string): Promise<string> {
	const full = fullPath(path);

	return realpath(full).catch(() => full);
}

/** Replaces the file whole, so nobody reads half of it; a link stays a link. */
async function replaceFile(path: string, text: string): Promise<void> {
	const real = await realFile(path);
	const next = join(dirname(real), `.${basename(real)}.${String(process.pid)}`);
	await writeFile(next, text);
	await rename(next, real);
}

function fullPath(typed: string): string {
	const path = typed.startsWith("~/") ? join(homedir(), typed.slice(2)) : typed;

	if (!isAbsolute(path) || !path.endsWith(".json")) {
		throw invalid("args", `gateway: ${typed} is not a full path to a .json file`, {
			message: messages.message("notAPath"),
		});
	}

	return path;
}

function unusable(error: unknown): Error {
	const reason = reasonOf(error);

	return invalid("args", `gateway: ${reason}`, { message: messages.message("fileProblem", reason) });
}

function reasonOf(error: unknown): string {
	return error instanceof Error ? error.message : String(error);
}

function isMissing(error: unknown): boolean {
	return error instanceof Error && "code" in error && error.code === "ENOENT";
}
