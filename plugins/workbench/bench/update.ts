// Whether data that one version of a plugin saved opens in the next: the old one fills a test Pi, the new one starts on
// that Pi's data.
import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { rm } from "node:fs/promises";
import { dirname, join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { promisify } from "node:util";
import {
	BACKGROUND_CONTEXT as context,
	type KindName,
	type ThingId,
	type WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { ThingKinds } from "@earendil-works/pi-roam/v1/server";
import { owner, type TestServer, thingsStore } from "@earendil-works/pi-roam/v1/testing";
import type { Kept, UpdateResult } from "../src/results.ts";
import { Parts } from "./parts.ts";
import { show } from "./pictures.ts";
import { type Plugin, pluginAt, withBases } from "./plugins.ts";
import { errorsOf, fill, kindsOf, SCENE, signedIn, start, type View } from "./world.ts";

const OPEN_MS = 3000;
const TEXT_MAX = 4000;
const DIFF_LINES = 14;
const VIEWS_MAX = 3;

export interface UpdateOptions {
	readonly old: string;
	readonly folder: string;
	readonly from: Omit<UpdateResult["from"], "version">;
	readonly step: (text: string) => void;
}

interface Row {
	readonly kind: KindName;
	readonly workspace: WorkspaceId;
	readonly thing: ThingId;
	readonly name: string;
}

/** A document or table a plugin keeps, as the store records it. */
interface Recorded {
	readonly version: number;
	readonly fingerprint: string;
	readonly rows: number;
}

export async function tryUpdate({ old, folder, from, step }: UpdateOptions): Promise<UpdateResult> {
	const since = Date.now();
	const [before, after] = await Promise.all([pluginAt(old), pluginAt(folder)]);
	step("saving");
	const saved = await save(before);

	const result = {
		from: { ...from, version: before.version },
		to: { version: after.version },
		kept: [],
		errors: [],
		sameVersion: [],
		diff: [],
		freshErrors: [],
	};

	if (saved.errors.length > 0) {
		await forget(saved);

		return { ...result, untried: saved.errors.join("\n").slice(0, TEXT_MAX), ms: Date.now() - since };
	}

	step("opening");
	const { kept, errors, pageErrors } = await openSaved(after, saved);
	step("fresh");
	const fresh = await save(after);
	await forget(fresh);

	const sameVersion = Object.entries(saved.records).flatMap(([name, { version, fingerprint }]) => {
		const changed = fresh.records[name];

		return changed?.version === version && changed.fingerprint !== fingerprint
			? [{ name: shortOf(name, after.name), version }]
			: [];
	});

	return {
		...result,
		kept,
		errors: [...errors, ...pageErrors],
		sameVersion,
		diff: sameVersion.length === 0 ? [] : await diffOf(old, folder),
		freshErrors: fresh.errors,
		ms: Date.now() - since,
	};
}

/** What a version left behind in a stopped test Pi. Plain data: another process may open it. */
export interface Saved {
	readonly dataDir: string;
	readonly views: readonly View[];
	readonly rows: readonly Row[];
	/** What each thing showed, by its id. */
	readonly values: Readonly<Record<string, string>>;
	readonly records: Readonly<Record<string, Recorded>>;
	readonly errors: string[];
}

/** Fills a test Pi with `plugin`'s version and stops it. Its data stays until `openSaved` or `forget`. */
export async function save(plugin: Plugin): Promise<Saved> {
	const server = await start(await withBases(plugin.folder));

	try {
		const { views } = await fill(server, plugin, join(plugin.folder, SCENE));
		const rows = await rowsOf(server, plugin.name);
		const values: Record<string, string> = {};

		for (const row of rows) {
			values[row.thing] = await valuesOf(server, row);
		}

		const errors = errorsOf(server);
		await server.stop(context);

		return { dataDir: server.dataDir, views, rows, values, records: recordsOf(server.dataDir, plugin.name), errors };
	} catch (error) {
		await server.close(context);
		throw error;
	}
}

/** Removes the test Pi's whole folder: its data has a folder of its own in there. */
export const forget = async ({ dataDir }: Pick<Saved, "dataDir">): Promise<void> =>
	rm(dirname(dataDir), { recursive: true, force: true });

export interface Opened extends Pick<UpdateResult, "kept" | "errors"> {
	/** What failed only once the pages showed the data. */
	readonly pageErrors: readonly string[];
}

/** Starts `plugin` on what was saved, opens all of it, then its pages, and removes it. */
export async function openSaved(plugin: Plugin, { dataDir, views, rows, values, records }: Saved): Promise<Opened> {
	const server = await start(await withBases(plugin.folder), dataDir);

	try {
		const opened: Record<string, string> = {};
		const failures: string[] = [];

		for (const row of rows) {
			try {
				opened[row.thing] = await valuesOf(server, row);
			} catch (error) {
				failures.push(`${row.kind}: ${error instanceof Error ? error.message : String(error)}`);
			}
		}

		const errors = told([...errorsOf(server), ...failures]);
		const pageErrors = errors.length === 0 ? await errorsOnPages(server, views) : [];
		await server.stop(context);
		const then = recordsOf(dataDir, plugin.name);

		const tables = Object.entries(records).flatMap(([name, { rows: count }]) =>
			name.includes(":") && count > 0
				? [{ name: shortOf(name, plugin.name), saved: count, opened: then[name]?.rows ?? 0 }]
				: [],
		);

		return { kept: [...keptThings(rows, values, opened, plugin.name), ...tables], errors, pageErrors };
	} finally {
		await server.close(context);
		await forget({ dataDir });
	}
}

const told = (errors: readonly string[]): string[] => [...new Set(errors)].map((text) => text.slice(0, TEXT_MAX));

/** Everything of the plugin's own kinds, wherever it lives. */
async function rowsOf(server: TestServer, plugin: string): Promise<Row[]> {
	const store = await thingsStore(server.host, context);
	const kinds = new Set<string>(await kindsOf(server, plugin));
	const rows: Row[] = [];
	const open: WorkspaceId[] = [store.pi];

	for (let at = open.pop(); at !== undefined; at = open.pop()) {
		rows.push(...(await store.placesIn(at, context)).filter(({ kind }) => kinds.has(kind)));
		open.push(...(await store.children(at, context)).map(({ workspace }) => workspace));
	}

	return rows;
}

/** What a thing shows to whoever opens it, as text. */
async function valuesOf(server: TestServer, { kind, workspace, thing }: Row): Promise<string> {
	const { value: kinds } = await server.host.registry(ThingKinds, context);
	const registered = kinds.get(kind);

	if (registered === undefined) {
		throw new Error(`${kind} is gone`);
	}

	return server.host.root(async (ctx) => {
		const held = await ctx.get(registered.value.contract, { workspace, thing }, { readyTimeout: OPEN_MS });

		const values = Object.entries(held).flatMap(([name, member]: [string, unknown]) => {
			try {
				return name !== "state" && typeof member === "object" && member !== null && "value" in member
					? [[name, member.value]]
					: [];
			} catch {
				// It follows something outside the thing, so nothing of it is stored here.
				return [];
			}
		});

		return JSON.stringify(Object.fromEntries(values));
	}, context);
}

async function errorsOnPages(server: TestServer, views: readonly View[]): Promise<string[]> {
	const browser = await signedIn(server, await owner(server, context));

	try {
		for (const view of views.slice(0, VIEWS_MAX)) {
			await show(browser, `http://127.0.0.1:${String(server.port)}`, view);
		}

		const found = (await new Parts(server).errors()).map(({ message, where }) =>
			where === null ? message : `${message} (${where})`,
		);

		return told([...errorsOf(server), ...(found.length > 0 ? found : browser.errors)]);
	} finally {
		await browser.close();
	}
}

function keptThings(
	rows: readonly Row[],
	values: Readonly<Record<string, string>>,
	opened: Readonly<Record<string, string>>,
	plugin: string,
): Kept[] {
	return [...Map.groupBy(rows, ({ kind }) => kind)].map(([kind, all]) => ({
		name: shortOf(kind, plugin),
		saved: all.length,
		opened: all.filter(({ thing }) => thing in opened).length,
		same: all.filter(({ thing }) => isSame(values[thing], opened[thing])).length,
	}));
}

/** What the new version adds is no change to what was saved. */
function isSame(before: string | undefined, after: string | undefined): boolean {
	if (before === undefined || after === undefined) {
		return false;
	}

	const now = JSON.parse(after) as Record<string, unknown>;

	return Object.entries(JSON.parse(before) as Record<string, unknown>).every(
		([name, value]) => JSON.stringify(now[name]) === JSON.stringify(value),
	);
}

function recordsOf(dataDir: string, plugin: string): Record<string, Recorded> {
	const file = join(dataDir, "server", "store.sqlite");

	if (!existsSync(file)) {
		return {};
	}

	const store = new DatabaseSync(file, { readOnly: true });

	try {
		const documents = store
			.prepare(
				"select kind, version, fingerprint, count(*) as rows from chord_documents where owner like ? group by kind",
			)
			.all(`${plugin}.%`) as unknown as (Recorded & { kind: string })[];

		const tables = store
			.prepare("select name, definition from chord_tables where name like ?")
			.all(`${plugin}.%`) as {
			name: string;
			definition: string;
		}[];

		return Object.fromEntries([
			...documents.map(({ kind, ...recorded }) => [kind, recorded] as const),
			...tables.map(({ name, definition }) => {
				const { version, fingerprint } = JSON.parse(definition) as Recorded;
				const counted = store.prepare(`select count(*) as rows from "${name.replaceAll('"', '""')}"`).get();

				return [name, { version, fingerprint, rows: Number(counted?.["rows"] ?? 0) }] as const;
			}),
		]);
	} finally {
		store.close();
	}
}

const shortOf = (name: string, plugin: string): string => (name.split(":").at(-1) ?? name).slice(plugin.length + 1);

/** The lines that differ in what both versions store, leaving out tests and what people read. */
async function diffOf(old: string, folder: string): Promise<string[]> {
	for (const file of ["contract.ts", "server.ts"]) {
		const diff = await promisify(execFile)("git", [
			"diff",
			"--no-index",
			"-U0",
			join(old, file),
			join(folder, file),
		]).then(
			({ stdout }) => stdout,
			// It exits with 1 when the files differ.
			(error: unknown) => (error as { readonly stdout?: string }).stdout ?? "",
		);

		const lines = diff.split("\n").filter((line) => /^[+-](?![+-])/.test(line) && line.trim().length > 1);

		if (lines.length > 0) {
			return lines.slice(0, DIFF_LINES);
		}
	}

	return [];
}
