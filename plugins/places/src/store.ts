// The plugin's rows: every place it made (kind, parent, name), each config folder with its last apply, each
// workstream's memory and repos, and the Roam items `place.json` made (so an apply changes only its own).
import {
	arr,
	bool,
	eq,
	type FacetHost,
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
const PlaceThings = obj({ kind: str(), fileId: str(), config: str(), memory: str(), repos: str() });

/** A workstream's model: its own, or following the one above (the last one given, as JSON). */
const Follow = obj({ own: bool(), last: str() });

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
		/** The repos and pages a workstream references, and its connections (none: empty). */
		linksAt: method(
			obj({ workspace: str() }),
			obj({ references: arr(RepoReference), links: arr(LinkReference), connections: arr(RepoConnection) }),
		),
		/** Every workstream's connections, by workspace. */
		allConnections: method(obj({}), arr(obj({ workspace: str(), connections: arr(RepoConnection) }))),
		/** Replaces a repos thing's references and connections. */
		setLinks: method(obj({ thing: str(), references: arr(RepoReference), connections: arr(RepoConnection) }), nul()),
		workstreamLinks: queries(obj({ workstreams: arr(WorkstreamLink) }), { one: obj({ thing: str() }) }),
		/** Every workstream's references to other workstreams, by workspace. */
		allWorkstreamLinks: method(obj({}), arr(obj({ workspace: str(), workstreams: arr(WorkstreamLink) }))),
		/** The workstream a repos thing belongs to: `""` when none. */
		reposPlace: method(obj({ thing: str() }), str()),
		/** Replaces a repos thing's references to other workstreams. */
		setWorkstreamLinks: method(obj({ thing: str(), workstreams: arr(WorkstreamLink) }), nul()),
		pageLinks: queries(obj({ links: arr(LinkReference) }), { one: obj({ thing: str() }) }),
		/** Replaces the pages a repos thing references. */
		setPageLinks: method(obj({ thing: str(), links: arr(LinkReference) }), nul()),
		configs: queries(obj({ workspace: str(), folder: str(), report: ApplyReport }), { one: obj({ thing: str() }) }),
		putPlace: method(obj({ workspace: str(), kind: str(), parent: str(), name: str() }), nul()),
		startMemory: method(obj({ thing: str(), workspace: str() }), nul()),
		memoryOf: method(obj({ thing: str() }), str()),
		setMemory: method(obj({ thing: str(), text: str() }), nul()),
		startRepos: method(
			obj({
				thing: str(),
				workspace: str(),
				repos: arr(str()),
				references: arr(RepoReference),
				links: arr(LinkReference),
				connections: arr(RepoConnection),
			}),
			nul(),
		),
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

		type Tx = Parameters<Parameters<typeof self.tx>[0]>[0];
		type TxCtx = Parameters<typeof self.tx>[1];

		const write = async (ctx: TxCtx, fn: (tx: Tx) => void): Promise<null> =>
			self.tx(async (tx) => {
				fn(tx);

				return Promise.resolve(null);
			}, ctx);

		/** Writes what a repos thing links to, with the place its repo list says it belongs to. */
		const writeLinks = async (
			thing: string,
			ctx: TxCtx,
			fn: (tx: Tx, key: { thing: string; workspace: string }) => void,
		): Promise<null> =>
			self.tx(async (tx) => {
				fn(tx, { thing, workspace: (await tx.get(repoLists, { thing }))?.workspace ?? "" });

				return null;
			}, ctx);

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
						references: referencesOf(references),
						connections: connectionsOf(connections),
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
			pageLinks: self.queries(
				pageLinks,
				{ map: ({ links: stored }) => ({ links: pageLinksOf(stored) }), reads: ["links"] },
				{ one: ({ thing }: { thing: string }) => query(PageLinks).where((row) => eq(row.thing, thing)) },
			),
			allWorkstreamLinks: async (_args, ctx) =>
				(await all(workstreamLinks.rows(query(WorkstreamLinks), ctx))).map(({ workspace, workstreams }) => ({
					workspace,
					workstreams: workstreamsOf(workstreams),
				})),
			reposPlace: async ({ thing }, ctx) => (await repoLists.get({ thing }, ctx))?.workspace ?? "",
			setWorkstreamLinks: async ({ thing, workstreams }, ctx) =>
				writeLinks(thing, ctx, (tx, key) => {
					tx.put(workstreamLinks, { ...key, workstreams: JSON.stringify(workstreams) });
				}),
			setPageLinks: async ({ thing, links: wanted }, ctx) =>
				writeLinks(thing, ctx, (tx, key) => {
					tx.put(pageLinks, { ...key, links: JSON.stringify(wanted) });
				}),
			linksAt: async ({ workspace }, ctx) => {
				const own = query(Links).where((row) => eq(row.workspace, workspace));
				const [row] = (await links.page(own, 1, ctx)).items;
				const ownPages = query(PageLinks).where((each) => eq(each.workspace, workspace));
				const [pages] = (await pageLinks.page(ownPages, 1, ctx)).items;

				return {
					references: referencesOf(row?.references ?? "[]"),
					links: pageLinksOf(pages?.links ?? "[]"),
					connections: connectionsOf(row?.connections ?? "[]"),
				};
			},
			allConnections: async (_args, ctx) =>
				(await all(links.rows(query(Links), ctx))).map(({ workspace, connections }) => ({
					workspace,
					connections: connectionsOf(connections),
				})),
			setLinks: async ({ thing, references, connections }, ctx) =>
				writeLinks(thing, ctx, (tx, key) => {
					tx.put(links, {
						...key,
						references: JSON.stringify(references),
						connections: JSON.stringify(connections),
					});
				}),
			putPlace: async (row, ctx) =>
				write(ctx, (tx) => {
					tx.put(places, row);
				}),
			startMemory: async ({ thing, workspace }, ctx) =>
				write(ctx, (tx) => {
					tx.put(memories, { thing, workspace, text: "" });
				}),
			memoryOf: async ({ thing }, ctx) => (await memories.get({ thing }, ctx))?.text ?? "",
			setMemory: async ({ thing, text }, ctx) =>
				write(ctx, (tx) => {
					tx.update(memories, { thing }, { text });
				}),
			startRepos: async ({ thing, workspace, repos, references, links: pages, connections }, ctx) =>
				write(ctx, (tx) => {
					tx.put(repoLists, { thing, workspace, repos: JSON.stringify(repos) });

					tx.put(links, {
						thing,
						workspace,
						references: JSON.stringify(references),
						connections: JSON.stringify(connections),
					});

					tx.put(pageLinks, { thing, workspace, links: JSON.stringify(pages) });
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
				all(
					managed.rows(
						query(Managed).where((row) => eq(row.workspace, workspace)),
						ctx,
					),
				),
			putManaged: async (row, ctx) =>
				write(ctx, (tx) => {
					tx.put(managed, row);
				}),
			dropManaged: async ({ key }, ctx) =>
				write(ctx, (tx) => {
					tx.delete(managed, { key });
				}),
			kindOf: async ({ workspace }, ctx) => (await places.get({ workspace }, ctx))?.kind ?? "",
			configAt: async ({ workspace }, ctx) => {
				const own = query(Configs).where((row) => eq(row.workspace, workspace));

				return (await configs.page(own, 1, ctx)).items.map(({ thing, folder, report }) => ({
					thing,
					folder,
					report: reportOf(report),
				}));
			},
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
			followOf: async ({ workspace }, ctx) => {
				const row = await follows.get({ workspace }, ctx);

				return { own: row?.own ?? false, last: row?.last ?? "" };
			},
			participantStarts: async (_args, ctx) =>
				(await all(participantStarts.rows(query(ParticipantStarts), ctx))).map(({ workspace }) => workspace),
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
			thingsAt: async ({ workspace }, ctx) => {
				const config = query(Configs).where((row) => eq(row.workspace, workspace));
				const memory = query(Memories).where((row) => eq(row.workspace, workspace));
				const repos = query(RepoLists).where((row) => eq(row.workspace, workspace));

				return {
					kind: (await places.get({ workspace }, ctx))?.kind ?? "",
					fileId: (await fileIds.get({ workspace }, ctx))?.fileId ?? "",
					config: (await configs.page(config, 1, ctx)).items[0]?.thing ?? "",
					memory: (await memories.page(memory, 1, ctx)).items[0]?.thing ?? "",
					repos: (await repoLists.page(repos, 1, ctx)).items[0]?.thing ?? "",
				};
			},
			byFileId: async ({ fileId }, ctx) => {
				const same = query(FileIds).where((row) => eq(row.fileId, fileId));

				return (await fileIds.page(same, 1, ctx)).items[0]?.workspace ?? "";
			},
			all: async (_args, ctx) => {
				const mem = byWorkspace(await all(memories.rows(query(Memories), ctx)));
				const rep = byWorkspace(await all(repoLists.rows(query(RepoLists), ctx)));
				const cfg = byWorkspace(await all(configs.rows(query(Configs), ctx)));
				const ids = byWorkspace(await all(fileIds.rows(query(FileIds), ctx)));

				return (await all(places.rows(query(Places), ctx))).map((place) => ({
					...place,
					configFolder: cfg.get(place.workspace)?.folder ?? "",
					memory: mem.get(place.workspace)?.text ?? "",
					repos: reposOf(rep.get(place.workspace)?.repos ?? "[]"),
					fileId: ids.get(place.workspace)?.fileId ?? "",
				}));
			},
		};
	});
}

async function all<T>(rows: AsyncIterable<T>): Promise<T[]> {
	const out: T[] = [];

	for await (const row of rows) {
		out.push(row);
	}

	return out;
}

function byWorkspace<T extends { readonly workspace: string }>(rows: readonly T[]): ReadonlyMap<string, T> {
	return new Map(rows.map((row) => [row.workspace, row]));
}

const reposOf = (json: string) => JSON.parse(json) as string[];

const referencesOf = (json: string) => JSON.parse(json) as Static<typeof RepoReference>[];

const connectionsOf = (json: string) => JSON.parse(json) as Static<typeof RepoConnection>[];

const pageLinksOf = (json: string) => JSON.parse(json) as Static<typeof LinkReference>[];

const workstreamsOf = (json: string) => JSON.parse(json) as Static<typeof WorkstreamLink>[];

const reportOf = (json: string) => JSON.parse(json) as Report;
