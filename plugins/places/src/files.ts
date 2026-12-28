// Import and export: a folder of `place.json` files becomes places (made, or updated when one was imported with the
// same id before), and a place with the places in it becomes such a folder. Server code only.
import { basename } from "node:path";
import type { Ctx, PiRoamPrincipal, Reference, WorkspaceId } from "@earendil-works/pi-roam/v1";
import { makeThing, makeWorkspace, type Things } from "@earendil-works/pi-roam/v1/server";
import { ConfigKind, type MemoryId, Profile, Workstream } from "../contract.ts";
import { applyPlaceFile } from "./apply.ts";
import { type PlaceExport, type PlaceTree, readInstructions, readPlaceJson, readTree, writeExport } from "./machine.ts";
import { MemoryTexts } from "./memory-text.ts";
import type { WantedWorkstream } from "./place-file.ts";
import { instructionsAt, livePlace, makerOf } from "./roam.ts";
import type { PlacesStore } from "./store.ts";

type Store = Reference<typeof PlacesStore>;

interface Deps {
	readonly things: Reference<typeof Things>;
	readonly store: Store;
}

/** What an import did (see `ImportReport`). */
export interface Imported {
	readonly workspace: string;
	readonly made: string[];
	readonly updated: string[];
	readonly problems: string[];
}

/** Makes or updates the places in `folder` (its `place.json` and every subfolder holding one) right below `parent`. */
export async function importFolder(
	{ folder, parent }: { readonly folder: string; readonly parent: WorkspaceId },
	deps: Deps,
	ctx: Ctx<PiRoamPrincipal>,
): Promise<Imported> {
	const tree = await readTree(folder);
	const report: Imported = { workspace: "", made: [], updated: [], problems: [] };
	const linking: Linking[] = [];
	const top = await importPlace(tree, parent, "", deps, { report, linking }, ctx);

	// Once every place is in, so a workstream can reference one imported after it.
	for (const { workspace, here, wanted } of linking) {
		await linkWorkstreams(workspace, here, wanted, deps.store, report, ctx);
	}

	return { ...report, workspace: top };
}

/** A workstream of the import and the workstreams its `place.json` references. */
interface Linking {
	readonly workspace: WorkspaceId;
	readonly here: string;
	readonly wanted: readonly WantedWorkstream[];
}

/** Sets the workstreams `workspace` references to `wanted`, each found by its `place.json` id. */
async function linkWorkstreams(
	workspace: WorkspaceId,
	here: string,
	wanted: readonly WantedWorkstream[],
	store: Store,
	report: Imported,
	ctx: Ctx<PiRoamPrincipal>,
): Promise<void> {
	const at = await store.thingsAt({ workspace }, ctx);

	if (at.repos === "") {
		return;
	}

	const workstreams = [];

	for (const { id, reason } of wanted) {
		const found = await store.byFileId({ fileId: id }, ctx);

		if (found === "" || found === workspace || (await store.kindOf({ workspace: found }, ctx)) !== "workstream") {
			report.problems.push(`${here}: no other workstream has the place.json id "${id}" (left out)`);
		} else {
			workstreams.push({ workstream: found, reason });
		}
	}

	await store.setWorkstreamLinks({ thing: at.repos, workspace, workstreams }, ctx);
}

async function importPlace(
	tree: PlaceTree,
	parent: WorkspaceId,
	path: string,
	deps: Deps,
	{ report, linking }: { readonly report: Imported; readonly linking: Linking[] },
	ctx: Ctx<PiRoamPrincipal>,
): Promise<WorkspaceId> {
	const { meta, problems } = tree.file;
	const kind = meta.kind ?? (meta.repos.length > 0 ? "workstream" : "profile");
	const name = meta.name ?? basename(tree.folder);
	const here = `${path}${path === "" ? "" : " → "}${name}`;
	const existing = meta.id === undefined ? "" : await deps.store.byFileId({ fileId: meta.id }, ctx);
	const alive = existing !== "" && (await deps.store.kindOf({ workspace: existing }, ctx)) === kind;
	let workspace: WorkspaceId;

	if (alive) {
		workspace = existing as WorkspaceId;
		await updatePlace(workspace, tree, deps, ctx);
		report.updated.push(here);
	} else {
		const input = { configFolder: tree.folder, ...(meta.id === undefined ? {} : { fileId: meta.id }) };
		const by = makerOf(ctx);

		workspace =
			kind === "profile"
				? (await makeWorkspace(deps.things, Profile, { workspace: parent, name, input, by }, ctx)).workspace
				: (
						await makeWorkspace(
							deps.things,
							Workstream,
							{
								workspace: parent,
								name,
								input: {
									...input,
									repos: [...meta.repos],
									references: [...meta.references],
									links: [...meta.links],
									connections: [...meta.connections],
								},
								by,
							},
							ctx,
						)
					).workspace;

		report.made.push(here);
	}

	// The apply's report has the file's problems and those of applying it (made with the place, or by updatePlace).
	const [config] = await deps.store.configAt({ workspace }, ctx);
	const applied = config?.report.at === 0 ? problems : (config?.report.problems ?? problems);
	report.problems.push(...applied.map((p) => `${here}: ${p}`));

	if (tree.memory !== undefined) {
		await adoptMemory(workspace, tree.memory, deps.store, ctx);
	}

	if (kind === "workstream") {
		linking.push({ workspace, here, wanted: meta.workstreams });
	} else if (meta.workstreams.length > 0) {
		report.problems.push(`${here}: only a workstream references workstreams (left out)`);
	}

	for (const child of tree.children) {
		try {
			await importPlace(child, workspace, here, deps, { report, linking }, ctx);
		} catch (error) {
			report.problems.push(`${here} → ${basename(child.folder)}: ${messageOf(error)}`);
		}
	}

	return workspace;
}

/** Points an imported place at its folder again, applies its `place.json` and sets its repos to the file's. */
async function updatePlace(workspace: WorkspaceId, tree: PlaceTree, deps: Deps, ctx: Ctx<PiRoamPrincipal>) {
	const at = await deps.store.thingsAt({ workspace }, ctx);

	if (at.config === "") {
		await makeThing(
			deps.things,
			ConfigKind,
			{
				workspace,
				name: "Config folder",
				input: { folder: tree.folder },
				by: makerOf(ctx),
				key: `${workspace}:config`,
			},
			ctx,
		);
	} else {
		await deps.store.setFolder({ thing: at.config, folder: tree.folder }, ctx);
	}

	const report = await applyPlaceFile({ workspace, folder: tree.folder }, deps, ctx);
	const [config] = await deps.store.configAt({ workspace }, ctx);

	if (config !== undefined) {
		await deps.store.setReport({ thing: config.thing, report }, ctx);
	}

	if (at.repos !== "") {
		const { repos, references, links, connections } = tree.file.meta;
		await deps.store.setRepos({ thing: at.repos, repos: [...repos] }, ctx);

		await deps.store.setLinks(
			{ thing: at.repos, workspace, references: [...references], connections: [...connections] },
			ctx,
		);

		await deps.store.setPageLinks({ thing: at.repos, workspace, links: [...links] }, ctx);
	}
}

/** Takes the file's memory where the workstream has none yet: Pi's memory is newer once agents keep it. */
async function adoptMemory(workspace: WorkspaceId, text: string, store: Store, ctx: Ctx<PiRoamPrincipal>) {
	const at = await store.thingsAt({ workspace }, ctx);
	const now = (await store.all({}, ctx)).find((row) => row.workspace === workspace)?.memory ?? "";

	if (at.memory !== "" && now.trim() === "") {
		await MemoryTexts.writing(at.memory as MemoryId, "", { kind: "server" }, ctx, async (memory) =>
			memory.setText(text.trim(), ctx),
		);
	}
}

/**
 * Writes `workspace` and the places in it into `folder/<name>/`: each `place.json` keeps its config folder's settings
 * with the place's id, kind, name and repos; instructions and skills come along, memory when asked. Places without a
 * `place.json` id get one (their path), so importing the folder again updates them.
 */
export async function exportPlace(
	{ workspace, folder, memory }: { readonly workspace: string; readonly folder: string; readonly memory: boolean },
	store: Store,
	ctx: Ctx<PiRoamPrincipal>,
): Promise<string[]> {
	const rows = await store.all({}, ctx);
	const byId = new Map(rows.map((row) => [row.workspace, row]));
	const top = byId.get(workspace);
	const linkedBy = new Map((await store.allWorkstreamLinks({}, ctx)).map((l) => [l.workspace, l.workstreams]));
	const referring: { readonly placeJson: Record<string, unknown>; readonly workspace: string }[] = [];

	if (top === undefined) {
		throw new Error("Not a profile or workstream.");
	}

	const build = async (row: (typeof rows)[number], idPath: string): Promise<PlaceExport> => {
		const live = await livePlace(row.workspace, ctx);
		const name = live?.name ?? row.name;
		const dir = slugOf(name);
		const fileId = row.fileId === "" ? `${idPath}${idPath === "" ? "" : "."}${dir}` : row.fileId;

		if (row.fileId === "") {
			await store.setFileId({ workspace: row.workspace, fileId }, ctx);
		}

		const own = row.configFolder === "" ? {} : await placeJsonOf(row.configFolder);
		const placeJson: Record<string, unknown> = { id: fileId, kind: row.kind, name, ...own };

		if (row.kind === "workstream") {
			placeJson["repos"] = row.repos;
			const links = await store.linksAt({ workspace: row.workspace }, ctx);
			delete placeJson["references"];
			delete placeJson["connections"];

			const references = [...links.references, ...(await store.pageLinksAt({ workspace: row.workspace }, ctx))];

			if (references.length > 0) {
				placeJson["references"] = references;
			}

			if (links.connections.length > 0) {
				placeJson["connections"] = links.connections;
			}

			delete placeJson["workstreams"];
			referring.push({ placeJson, workspace: row.workspace });
		}

		const children = rows.filter((r) => r.parent === row.workspace);

		return {
			dir,
			placeJson,
			instructions:
				row.configFolder === ""
					? await instructionsAt(row.workspace as WorkspaceId, ctx)
					: await readInstructions(row.configFolder).catch(() => ""),
			skillsFrom: row.configFolder === "" ? undefined : row.configFolder,
			memory: memory && row.kind === "workstream" ? row.memory : undefined,
			children: await Promise.all(children.map(async (child) => build(child, fileId))),
		};
	};

	const tree = await build(top, "");
	const fileIds = new Map((await store.all({}, ctx)).map((row) => [row.workspace, row.fileId]));

	// After the build, which gave the places in it their ids; one outside it without an id is left out.
	for (const { placeJson, workspace: at } of referring) {
		const workstreams = (linkedBy.get(at) ?? []).flatMap(({ workstream, reason }) => {
			const id = fileIds.get(workstream) ?? "";

			return id === "" ? [] : [{ id, reason }];
		});

		if (workstreams.length > 0) {
			placeJson["workstreams"] = workstreams;
		}
	}

	return writeExport(folder, tree);
}

/** A config folder's `place.json` as an object, without what export writes itself. */
async function placeJsonOf(folder: string): Promise<Record<string, unknown>> {
	const text = await readPlaceJson(folder).catch(() => undefined);

	if (text === undefined) {
		return {};
	}

	try {
		const json: unknown = JSON.parse(text);

		if (typeof json !== "object" || json === null || Array.isArray(json)) {
			return {};
		}

		const { id: _id, kind: _kind, name: _name, repos: _repos, ...rest } = json as Record<string, unknown>;

		return rest;
	} catch {
		return {};
	}
}

/** A folder name for a place's name: lowercase words joined by `-`. */
export function slugOf(name: string): string {
	const slug = name
		.normalize("NFKD")
		.replace(/[\u0300-\u036f]/g, "")
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, "-")
		.replace(/^-+|-+$/g, "");

	return slug === "" ? "place" : slug.slice(0, 60);
}

function messageOf(error: unknown): string {
	return error instanceof Error ? error.message : String(error);
}
