// The plugin's rows: every place it made (kind, parent, name), each config folder with its last apply, each
// workstream's memory and repos, and the Roam items `place.json` made (so an apply changes only its own).
import {
	arr,
	bool,
	eq,
	type FacetHost,
	type JsonValue,
	method,
	nul,
	obj,
	opt,
	type PiRoamPrincipal,
	queries,
	query,
	type Static,
	str,
} from "@earendil-works/pi-roam/v1";
import { ApplyReport, LinkReference, RepoConnection, RepoReference, WorkstreamLink } from "../contract.ts";
import { placesPlugin } from "../plugin.ts";

/** A place as the index reads it, with its workstream's memory and repos. */
export const PlaceRow = obj({
	workspace: str(),
	kind: str(),
	parent: str(),
	name: str(),
	configFolder: str(),
	memory: str(),
	repos: arr(str()),
	fileId: str(),
});

/** The things a place was made with (`""`: none), and its kind and `place.json` id. */
export const PlaceThings = obj({ kind: str(), fileId: str(), config: str(), memory: str(), repos: str() });

/** A workstream's model: its own, or following the one above (the last one given, as JSON). */
export const Follow = obj({ own: bool(), last: str() });

/** An item `place.json` made: its key (place, kind, name), its thing and the fingerprint of what made it. */
export const ManagedRow = obj({ key: str(), workspace: str(), thing: str(), fingerprint: str() });

const NO_REPORT: Report = { at: 0, applied: [], problems: [] };

type Report = Static<typeof ApplyReport>;

/** The plugin's store: its rows, their named queries and every write. */
// Version 2 added the workstreams a workstream references, version 3 the pages, version 4 who lets Participants start.
export const PlacesStore = placesPlugin.local("store", {
	version: 4,
	params: {},
	members: {
		memories: queries(obj({ text: str() }), { one: obj({ thing: str() }) }),
		repoLists: queries(obj({ repos: arr(str()) }), { one: obj({ thing: str() }) }),
		links: queries(obj({ references: arr(RepoReference), connections: arr(RepoConnection) }), {
			one: obj({ thing: str() }),
		}),
		/** A workstream's references and connections (none: empty). */
		linksAt: method(
			obj({ workspace: str() }),
			obj({ references: arr(RepoReference), connections: arr(RepoConnection) }),
		),
		/** Every workstream's references and connections, by workspace. */
		allLinks: method(
			obj({}),
			arr(obj({ workspace: str(), references: arr(RepoReference), connections: arr(RepoConnection) })),
		),
		/** Replaces a repos thing's references and connections. */
		setLinks: method(
			obj({
				thing: str(),
				workspace: str(),
				references: arr(RepoReference),
				connections: arr(RepoConnection),
			}),
			nul(),
		),
		workstreamLinks: queries(obj({ workstreams: arr(WorkstreamLink) }), { one: obj({ thing: str() }) }),
		/** Every workstream's references to other workstreams, by workspace. */
		allWorkstreamLinks: method(obj({}), arr(obj({ workspace: str(), workstreams: arr(WorkstreamLink) }))),
		/** The workstream a repos thing belongs to: `""` when none. */
		reposPlace: method(obj({ thing: str() }), str()),
		/** Replaces a repos thing's references to other workstreams. */
		setWorkstreamLinks: method(obj({ thing: str(), workspace: str(), workstreams: arr(WorkstreamLink) }), nul()),
		pageLinks: queries(obj({ links: arr(LinkReference) }), { one: obj({ thing: str() }) }),
		/** The pages a workstream references. */
		pageLinksAt: method(obj({ workspace: str() }), arr(LinkReference)),
		/** Replaces the pages a repos thing references. */
		setPageLinks: method(obj({ thing: str(), workspace: str(), links: arr(LinkReference) }), nul()),
		configs: queries(obj({ workspace: str(), folder: str(), report: ApplyReport }), { one: obj({ thing: str() }) }),
		putPlace: method(obj({ workspace: str(), kind: str(), parent: str(), name: str() }), nul()),
		startMemory: method(obj({ thing: str(), workspace: str() }), nul()),
		memoryOf: method(obj({ thing: str() }), str()),
		setMemory: method(obj({ thing: str(), text: str() }), nul()),
		startRepos: method(obj({ thing: str(), workspace: str(), repos: arr(str()) }), nul()),
		setRepos: method(obj({ thing: str(), repos: arr(str()) }), nul()),
		startConfig: method(obj({ thing: str(), workspace: str(), folder: str() }), nul()),
		setFolder: method(obj({ thing: str(), folder: str() }), nul()),
		setReport: method(obj({ thing: str(), report: ApplyReport }), nul()),
		managedOf: method(obj({ workspace: str() }), arr(ManagedRow)),
		putManaged: method(ManagedRow, nul()),
		dropManaged: method(obj({ key: str() }), nul()),
		kindOf: method(obj({ workspace: str() }), str()),
		/** The config thing at `workspace` with its folder: none or one. */
		configAt: method(obj({ workspace: str() }), arr(obj({ thing: str(), folder: str(), report: ApplyReport }))),
		forget: method(obj({ workspace: str() }), nul()),
		/** Every place, with its config folder, (workstreams) memory and repos, and its `place.json` id. */
		all: method(obj({}), arr(PlaceRow)),
		/** The things a place was made with (`""`: none), and its kind and `place.json` id. */
		thingsAt: method(obj({ workspace: str() }), PlaceThings),
		/** Remembers the `place.json` id a place was imported from or exported as, so an import again updates it. */
		setFileId: method(obj({ workspace: str(), fileId: str() }), nul()),
		/** The place with `place.json` id `fileId`: `""` when none. */
		byFileId: method(obj({ fileId: str() }), str()),
		/**
		 * Whether a workstream's model is its own (`place.json` sets one), and the model the plugin last gave it from
		 * above (JSON, `""`: none yet): a model other than both was set by hand, so it is its own too.
		 */
		followOf: method(obj({ workspace: str() }), Follow),
		/** The places whose Admin lets Participants start sessions there and below. */
		participantStarts: method(obj({}), arr(str())),
		letParticipants: method(obj({ workspace: str(), on: bool() }), nul()),
		setFollow: method(obj({ workspace: str(), own: opt(bool()), last: opt(str()) }), nul()),
	},
});

const Places = placesPlugin.table("places", {
	version: 1,
	columns: { workspace: str(), kind: str(), parent: str(), name: str() },
	key: ["workspace"],
});

const Memories = placesPlugin.table("memories", {
	version: 1,
	columns: { thing: str(), workspace: str(), text: str() },
	key: ["thing"],
});

const RepoLists = placesPlugin.table("repo-lists", {
	version: 1,
	columns: { thing: str(), workspace: str(), repos: str() },
	key: ["thing"],
});

const Configs = placesPlugin.table("configs", {
	version: 1,
	columns: { thing: str(), workspace: str(), folder: str(), report: str() },
	key: ["thing"],
});

const FileIds = placesPlugin.table("file-ids", {
	version: 1,
	columns: { workspace: str(), fileId: str() },
	key: ["workspace"],
});

const Links = placesPlugin.table("links", {
	version: 1,
	columns: { thing: str(), workspace: str(), references: str(), connections: str() },
	key: ["thing"],
});

const WorkstreamLinks = placesPlugin.table("workstream-links", {
	version: 1,
	columns: { thing: str(), workspace: str(), workstreams: str() },
	key: ["thing"],
});

const PageLinks = placesPlugin.table("page-links", {
	version: 1,
	columns: { thing: str(), workspace: str(), links: str() },
	key: ["thing"],
});

const Follows = placesPlugin.table("follows", {
	version: 1,
	columns: { workspace: str(), own: bool(), last: str() },
	key: ["workspace"],
});

const ParticipantStarts = placesPlugin.table("participant-starts", {
	version: 1,
	columns: { workspace: str() },
	key: ["workspace"],
});

const Managed = placesPlugin.table("managed", {
	version: 1,
	columns: { key: str(), workspace: str(), thing: str(), fingerprint: str() },
	key: ["key"],
});

/** Serves `PlacesStore` on `host`. */
export function serveStore(host: FacetHost<PiRoamPrincipal>): void {
	host.serve(PlacesStore, (_params, self) => {
		const places = self.table(Places);
		const memories = self.table(Memories);
		const repoLists = self.table(RepoLists);
		const configs = self.table(Configs);
		const managed = self.table(Managed);
		const fileIds = self.table(FileIds);
		const follows = self.table(Follows);
		const links = self.table(Links);
		const workstreamLinks = self.table(WorkstreamLinks);
		const pageLinks = self.table(PageLinks);
		const participantStarts = self.table(ParticipantStarts);

		const write = async (ctx: Parameters<typeof self.tx>[1], fn: (tx: Tx) => void): Promise<null> =>
			self.tx(async (tx) => {
				fn(tx);

				return Promise.resolve(null);
			}, ctx);

		type Tx = Parameters<Parameters<typeof self.tx>[0]>[0];

		return {
			memories: self.queries(
				memories,
				{ map: ({ text }) => ({ text }), reads: ["text"] },
				{ one: ({ thing }: { thing: string }) => query(Memories).where((row) => eq(row.thing, thing)) },
			),
			repoLists: self.queries(
				repoLists,
				{ map: ({ repos }) => ({ repos: reposOf(repos) }), reads: ["repos"] },
				{ one: ({ thing }: { thing: string }) => query(RepoLists).where((row) => eq(row.thing, thing)) },
			),
			configs: self.queries(
				configs,
				{
					map: ({ workspace, folder, report }) => ({ workspace, folder, report: reportOf(report) }),
					reads: ["workspace", "folder", "report"],
				},
				{ one: ({ thing }: { thing: string }) => query(Configs).where((row) => eq(row.thing, thing)) },
			),
			links: self.queries(
				links,
				{
					map: ({ references, connections }) => ({
						references: JSON.parse(references) as Static<typeof RepoReference>[],
						connections: JSON.parse(connections) as Static<typeof RepoConnection>[],
					}),
					reads: ["references", "connections"],
				},
				{ one: ({ thing }: { thing: string }) => query(Links).where((row) => eq(row.thing, thing)) },
			),
			workstreamLinks: self.queries(
				workstreamLinks,
				{ map: ({ workstreams }) => ({ workstreams: workstreamsOf(workstreams) }), reads: ["workstreams"] },
				{
					one: ({ thing }: { thing: string }) => query(WorkstreamLinks).where((row) => eq(row.thing, thing)),
				},
			),
			allWorkstreamLinks: async (_args, ctx) =>
				self.tx(async (tx) => {
					const out = [];

					for await (const row of tx.rows(workstreamLinks, query(WorkstreamLinks))) {
						out.push({ workspace: row.workspace, workstreams: workstreamsOf(row.workstreams) });
					}

					return out;
				}, ctx),
			reposPlace: async ({ thing }, ctx) =>
				self.tx(async (tx) => (await tx.get(repoLists, { thing }))?.workspace ?? "", ctx),
			setWorkstreamLinks: async ({ thing, workspace, workstreams }, ctx) =>
				self.tx(async (tx) => {
					const list = await tx.get(repoLists, { thing });

					tx.put(workstreamLinks, {
						thing,
						workspace: list?.workspace ?? workspace,
						workstreams: JSON.stringify(workstreams),
					});

					return null;
				}, ctx),
			pageLinks: self.queries(
				pageLinks,
				{ map: ({ links: stored }) => ({ links: pageLinksOf(stored) }), reads: ["links"] },
				{ one: ({ thing }: { thing: string }) => query(PageLinks).where((row) => eq(row.thing, thing)) },
			),
			pageLinksAt: async ({ workspace }, ctx) =>
				self.tx(async (tx) => {
					for await (const row of tx.rows(
						pageLinks,
						query(PageLinks).where((r) => eq(r.workspace, workspace)),
					)) {
						return pageLinksOf(row.links);
					}

					return [];
				}, ctx),
			setPageLinks: async ({ thing, workspace, links: wanted }, ctx) =>
				self.tx(async (tx) => {
					const list = await tx.get(repoLists, { thing });

					tx.put(pageLinks, {
						thing,
						workspace: list?.workspace ?? workspace,
						links: JSON.stringify(wanted),
					});

					return null;
				}, ctx),
			linksAt: async ({ workspace }, ctx) =>
				self.tx(async (tx) => {
					for await (const row of tx.rows(
						links,
						query(Links).where((r) => eq(r.workspace, workspace)),
					)) {
						return {
							references: JSON.parse(row.references) as Static<typeof RepoReference>[],
							connections: JSON.parse(row.connections) as Static<typeof RepoConnection>[],
						};
					}

					return { references: [], connections: [] };
				}, ctx),
			allLinks: async (_args, ctx) =>
				self.tx(async (tx) => {
					const out = [];

					for await (const row of tx.rows(links, query(Links))) {
						out.push({
							workspace: row.workspace,
							references: JSON.parse(row.references) as Static<typeof RepoReference>[],
							connections: JSON.parse(row.connections) as Static<typeof RepoConnection>[],
						});
					}

					return out;
				}, ctx),
			setLinks: async ({ thing, workspace, references, connections }, ctx) =>
				self.tx(async (tx) => {
					// The repos thing's own place, as its repo list keeps it.
					const list = await tx.get(repoLists, { thing });

					tx.put(links, {
						thing,
						workspace: list?.workspace ?? workspace,
						references: JSON.stringify(references),
						connections: JSON.stringify(connections),
					});

					return null;
				}, ctx),
			putPlace: async (row, ctx) =>
				write(ctx, (tx) => {
					tx.put(places, row);
				}),
			startMemory: async ({ thing, workspace }, ctx) =>
				write(ctx, (tx) => {
					tx.put(memories, { thing, workspace, text: "" });
				}),
			memoryOf: async ({ thing }, ctx) =>
				self.tx(async (tx) => (await tx.get(memories, { thing }))?.text ?? "", ctx),
			setMemory: async ({ thing, text }, ctx) =>
				write(ctx, (tx) => {
					tx.update(memories, { thing }, { text });
				}),
			startRepos: async ({ thing, workspace, repos }, ctx) =>
				write(ctx, (tx) => {
					tx.put(repoLists, { thing, workspace, repos: JSON.stringify(repos) });
				}),
			setRepos: async ({ thing, repos }, ctx) =>
				write(ctx, (tx) => {
					tx.update(repoLists, { thing }, { repos: JSON.stringify(repos) });
				}),
			startConfig: async ({ thing, workspace, folder }, ctx) =>
				write(ctx, (tx) => {
					tx.put(configs, { thing, workspace, folder, report: JSON.stringify(NO_REPORT) });
				}),
			setFolder: async ({ thing, folder }, ctx) =>
				write(ctx, (tx) => {
					tx.update(configs, { thing }, { folder });
				}),
			setReport: async ({ thing, report }, ctx) =>
				write(ctx, (tx) => {
					tx.update(configs, { thing }, { report: JSON.stringify(report) });
				}),
			managedOf: async ({ workspace }, ctx) =>
				self.tx(async (tx) => {
					const rows = [];

					for await (const row of tx.rows(
						managed,
						query(Managed).where((r) => eq(r.workspace, workspace)),
					)) {
						rows.push(row);
					}

					return rows;
				}, ctx),
			putManaged: async (row, ctx) =>
				write(ctx, (tx) => {
					tx.put(managed, row);
				}),
			dropManaged: async ({ key }, ctx) =>
				write(ctx, (tx) => {
					tx.delete(managed, { key });
				}),
			kindOf: async ({ workspace }, ctx) =>
				self.tx(async (tx) => (await tx.get(places, { workspace }))?.kind ?? "", ctx),
			configAt: async ({ workspace }, ctx) =>
				self.tx(async (tx) => {
					const rows = [];

					for await (const row of tx.rows(
						configs,
						query(Configs).where((r) => eq(r.workspace, workspace)),
					)) {
						rows.push({ thing: row.thing, folder: row.folder, report: reportOf(row.report) });
					}

					return rows;
				}, ctx),
			forget: async ({ workspace }, ctx) =>
				write(ctx, (tx) => {
					tx.delete(places, { workspace });
					tx.deleteWhere(memories, (row) => eq(row.workspace, workspace));
					tx.deleteWhere(repoLists, (row) => eq(row.workspace, workspace));
					tx.deleteWhere(configs, (row) => eq(row.workspace, workspace));
					tx.deleteWhere(managed, (row) => eq(row.workspace, workspace));
					tx.delete(fileIds, { workspace });
					tx.delete(follows, { workspace });
					tx.delete(participantStarts, { workspace });
					tx.deleteWhere(links, (row) => eq(row.workspace, workspace));
					tx.deleteWhere(workstreamLinks, (row) => eq(row.workspace, workspace));
					tx.deleteWhere(pageLinks, (row) => eq(row.workspace, workspace));
				}),
			followOf: async ({ workspace }, ctx) =>
				self.tx(async (tx) => {
					const row = await tx.get(follows, { workspace });

					return { own: row?.own ?? false, last: row?.last ?? "" };
				}, ctx),
			participantStarts: async (_args, ctx) =>
				self.tx(async (tx) => {
					const out = [];

					for await (const row of tx.rows(participantStarts, query(ParticipantStarts))) {
						out.push(row.workspace);
					}

					return out;
				}, ctx),
			letParticipants: async ({ workspace, on }, ctx) =>
				write(ctx, (tx) => {
					if (on) {
						tx.put(participantStarts, { workspace });
					} else {
						tx.delete(participantStarts, { workspace });
					}
				}),
			setFollow: async ({ workspace, own, last }, ctx) =>
				self.tx(async (tx) => {
					const row = await tx.get(follows, { workspace });
					tx.put(follows, { workspace, own: own ?? row?.own ?? false, last: last ?? row?.last ?? "" });

					return null;
				}, ctx),
			setFileId: async ({ workspace, fileId }, ctx) =>
				write(ctx, (tx) => {
					tx.deleteWhere(fileIds, (row) => eq(row.fileId, fileId));
					tx.put(fileIds, { workspace, fileId });
				}),
			thingsAt: async ({ workspace }, ctx) =>
				self.tx(async (tx) => {
					const first = async (rows: AsyncIterable<{ thing: string }>): Promise<string> => {
						for await (const row of rows) {
							return row.thing;
						}

						return "";
					};

					return {
						kind: (await tx.get(places, { workspace }))?.kind ?? "",
						fileId: (await tx.get(fileIds, { workspace }))?.fileId ?? "",
						config: await first(
							tx.rows(
								configs,
								query(Configs).where((r) => eq(r.workspace, workspace)),
							),
						),
						memory: await first(
							tx.rows(
								memories,
								query(Memories).where((r) => eq(r.workspace, workspace)),
							),
						),
						repos: await first(
							tx.rows(
								repoLists,
								query(RepoLists).where((r) => eq(r.workspace, workspace)),
							),
						),
					};
				}, ctx),
			byFileId: async ({ fileId }, ctx) =>
				self.tx(async (tx) => {
					for await (const row of tx.rows(
						fileIds,
						query(FileIds).where((r) => eq(r.fileId, fileId)),
					)) {
						return row.workspace;
					}

					return "";
				}, ctx),
			all: async (_args, ctx) =>
				self.tx(async (tx) => {
					const byWorkspace = async <T>(rows: AsyncIterable<{ workspace: string } & T>) => collect(rows);
					const mem = await byWorkspace(tx.rows(memories, query(Memories)));
					const rep = await byWorkspace(tx.rows(repoLists, query(RepoLists)));
					const cfg = await byWorkspace(tx.rows(configs, query(Configs)));
					const ids = await byWorkspace(tx.rows(fileIds, query(FileIds)));
					const out = [];

					for await (const place of tx.rows(places, query(Places))) {
						out.push({
							...place,
							configFolder: cfg.get(place.workspace)?.folder ?? "",
							memory: mem.get(place.workspace)?.text ?? "",
							repos: reposOf(rep.get(place.workspace)?.repos ?? "[]"),
							fileId: ids.get(place.workspace)?.fileId ?? "",
						});
					}

					return out;
				}, ctx),
		};
	});
}

async function collect<T extends { workspace: string }>(rows: AsyncIterable<T>): Promise<Map<string, T>> {
	const map = new Map<string, T>();

	for await (const row of rows) {
		map.set(row.workspace, row);
	}

	return map;
}

function reposOf(text: string): string[] {
	const parsed: JsonValue = JSON.parse(text) as JsonValue;

	return Array.isArray(parsed) ? parsed.filter((r): r is string => typeof r === "string") : [];
}

function pageLinksOf(json: string): Static<typeof LinkReference>[] {
	return JSON.parse(json) as Static<typeof LinkReference>[];
}

function workstreamsOf(text: string): Static<typeof WorkstreamLink>[] {
	return JSON.parse(text) as Static<typeof WorkstreamLink>[];
}

function reportOf(text: string): Report {
	return JSON.parse(text) as Report;
}
