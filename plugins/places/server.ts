// The plugin on the server: its store, the two workspace kinds (what each place is made with; `place.json` applied
// right after), the config, memory and repos kinds (kept in the store, so the index reads across places), the index
// and the tool switches.
import {
	type Ctx,
	callerKeyOf,
	defineFacet,
	forbidden,
	type Host,
	invalid,
	type PiRoamPrincipal,
	type Reference,
	type Source,
	type Static,
	type WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { type MachineId, ThisDevice } from "@earendil-works/pi-roam/v1/environments";
import { switchesValue } from "@earendil-works/pi-roam/v1/harness";
import { InstructionsKind } from "@earendil-works/pi-roam/v1/prompt";
import {
	OneThing,
	ServerRuntime,
	Things,
	thingServer,
	type WorkspaceThing,
	workspaceServer,
} from "@earendil-works/pi-roam/v1/server";
import { placedLocation } from "@earendil-works/pi-roam/v1/server/environments";
import { serveToolSwitches } from "@earendil-works/pi-roam/v1/server/harness";
import { nearestDefaults } from "@earendil-works/pi-roam/v1/server/sessions";
import { type SessionDefaults, SessionDefaultsKind } from "@earendil-works/pi-roam/v1/sessions";
import { RepoSources } from "./contract.server.ts";
import {
	ConfigKind,
	IndexKind,
	MemoryKind,
	Profile,
	type RepoConnection as RepoConnectionSchema,
	type RepoReference as RepoReferenceSchema,
	ReposKind,
	TOOL_SWITCHES,
	ToolsKind,
	Workstream,
	type WorkstreamLink as WorkstreamLinkSchema,
} from "./contract.ts";
import { placesPlugin } from "./plugin.ts";
import { applyPlaceFile } from "./src/apply.ts";
import { exportPlace, importFolder } from "./src/files.ts";
import { identityOf } from "./src/identity.ts";
import { joinsAt, joinsOf, type PlaceNode } from "./src/joins.ts";
import { cloneRepo, localRepos, readInstructions, readPlaceJson, readSkills, remoteRepos } from "./src/machine.ts";
import { MemoryTexts } from "./src/memory-text.ts";
import { offeredRepos, serveOffered } from "./src/offered.ts";
import { startFor, startRules } from "./src/participants.ts";
import { fingerprintOf, instructionsItem, parsePlaceFile, type WantedLink } from "./src/place-file.ts";
import { servePlaceNotes } from "./src/place-notes.ts";
import { livePlace, server } from "./src/roam.ts";
import { isSandbox, reposInSandboxes } from "./src/sandbox.ts";
import { PlacesStore, serveStore } from "./src/store.ts";
import { summaries } from "./src/summaries.ts";
import { checkThisDevice, mayUseThisDevice } from "./src/this-device.ts";

// Version 2 added the import and export switches, version 3 reference, unreference, connect and disconnect: a stored
// list of switches off stays as it was.
const ToolSwitches = placesPlugin.thingValue(ToolsKind, "switches", {
	...switchesValue(TOOL_SWITCHES),
	version: 3,
	migrate: (old) =>
		Array.isArray(old)
			? old.filter(
					(s): s is (typeof TOOL_SWITCHES)[number] =>
						typeof s === "string" && (TOOL_SWITCHES as readonly string[]).includes(s),
				)
			: [],
});

export default defineFacet((host) => {
	serveStore(host);
	serveOffered(host);
	servePlaceNotes(host);
	serveToolSwitches(host, ToolsKind, TOOL_SWITCHES, ToolSwitches);

	workspaceServer(host, Profile, {
		making: async ({ workspace, parent, name, input, by }, ctx) => {
			await checkConfigFolder(parent, input.configFolder, by, ctx);

			await withStore(ctx, async (store) => {
				if ((await store.kindOf({ workspace: parent }, ctx)) === "workstream") {
					throw invalid("args", "A profile can't live inside a workstream.");
				}

				await store.putPlace({ workspace, kind: "profile", parent, name }, ctx);

				if (input.fileId !== undefined) {
					await store.setFileId({ workspace, fileId: input.fileId }, ctx);
				}
			});

			return { things: startThings(input) };
		},
		made: async ({ workspace }, ctx) => applyAt(workspace, ctx),
		workspaceGone: async (workspace, ctx) => {
			await withStore(ctx, async (store) => store.forget({ workspace }, ctx));
		},
	});

	workspaceServer(host, Workstream, {
		making: async ({ workspace, parent, name, input, by }, ctx) => {
			await checkConfigFolder(parent, input.configFolder, by, ctx);

			await withStore(ctx, async (store) => {
				await store.putPlace({ workspace, kind: "workstream", parent, name }, ctx);

				if (input.fileId !== undefined) {
					await store.setFileId({ workspace, fileId: input.fileId }, ctx);
				}
			});

			const repos = input.repos ?? [];
			const defaults = await startDefaults(parent, repos, by, ctx);

			const things: WorkspaceThing[] = [
				...startThings(input),
				{ kind: MemoryKind, name: "Memory", input: {}, fixed: true },
				{
					kind: ReposKind,
					name: "Repos",
					input: {
						repos,
						references: input.references ?? [],
						connections: input.connections ?? [],
						links: input.links ?? [],
					},
					fixed: true,
				},
			];

			if (defaults !== undefined) {
				things.push({ kind: SessionDefaultsKind, name: "Session defaults", input: { defaults }, fixed: false });
			}

			return { things };
		},
		made: async ({ workspace }, ctx) => applyAt(workspace, ctx),
		workspaceGone: async (workspace, ctx) => {
			await withStore(ctx, async (store) => store.forget({ workspace }, ctx));
		},
	});

	thingServer(host, ConfigKind, {
		making: async ({ thing, workspace, input, by }, ctx) => {
			// One made with its place comes before that place is there, and was checked where the place is made.
			if ((await livePlace(workspace, ctx)) !== undefined) {
				await checkConfigFolder(workspace, input.folder, by, ctx);
			}

			await withStore(ctx, async (store) => store.startConfig({ thing, workspace, folder: input.folder }, ctx));
		},
		implement: ({ thing, workspace, caller, self }) => {
			keepRoot(self.registry(ServerRuntime));
			const store = self.get(PlacesStore, {});
			const row = self.liveQuery(store.configs.one, { thing }, { first: 1 });
			const current = self.derive([row], ([{ rows }]) => rows[0] ?? null);

			return {
				folder: () => self.derive([current], ([r]) => r?.folder ?? ""),
				report: () => self.derive([current], ([r]) => r?.report ?? { at: 0, applied: [], problems: [] }),
				setFolder: async ({ folder }, ctx) => {
					await checkConfigFolder(workspace, folder, caller, ctx);

					return store.setFolder({ thing, folder }, ctx);
				},
				apply: async (ctx) => {
					const r = current.value;

					if (r === null) {
						throw invalid("args", "This config folder isn't set up yet.");
					}

					const things = await ctx.get(Things, {});

					try {
						const report = await applyPlaceFile(
							{ workspace: r.workspace as WorkspaceId, folder: r.folder },
							{ things, store },
							ctx,
						);

						await store.setReport({ thing, report }, ctx);

						return report;
					} finally {
						things.release();
					}
				},
				prompt: async (ctx) => {
					const folder = current.value?.folder ?? "";

					if (folder === "") {
						return { instructions: "", skills: [] };
					}

					try {
						const own = { instructions: await readInstructions(folder), skills: await readSkills(folder) };
						const at = current.value?.workspace ?? "";
						await keepInstructions(store, at as WorkspaceId, own.instructions, ctx);

						// A workstream's references and connections are its Repos thing's (set from the file at import).
						if ((await store.kindOf({ workspace: at }, ctx)) !== "profile") {
							return own;
						}

						return { ...own, ...(await profileLinks(folder)) };
					} catch (error) {
						const why = error instanceof Error ? error.message : String(error);

						return { instructions: `(This config folder can't be read: ${why}.)`, skills: [] };
					}
				},
			};
		},
	});

	thingServer(host, MemoryKind, {
		making: async ({ thing, workspace }, ctx) => {
			await withStore(ctx, async (store) => store.startMemory({ thing, workspace }, ctx));
		},
		texts: [MemoryTexts],
		implement: ({ thing, caller, self }) => {
			const store = self.get(PlacesStore, {});
			const row = self.liveQuery(store.memories.one, { thing }, { first: 1 });
			const live = MemoryTexts.at(self, thing, caller);

			return {
				...live.members,
				text: () => self.derive([row], ([{ rows }]) => rows[0]?.text ?? ""),
				set: async ({ text, base }, ctx) => {
					await live.setText(text, ctx, base === undefined ? {} : { base });

					return null;
				},
			};
		},
	});

	thingServer(host, ReposKind, {
		making: async ({ thing, workspace, input }, ctx) => {
			await withStore(ctx, async (store) => {
				await store.startRepos({ thing, workspace, repos: input.repos }, ctx);

				await store.setLinks(
					{ thing, workspace, references: input.references ?? [], connections: input.connections ?? [] },
					ctx,
				);

				await store.setPageLinks({ thing, workspace, links: input.links ?? [] }, ctx);
			});
		},
		implement: ({ thing, workspace, caller, self }) => {
			const sources = self.registry(RepoSources);
			const store = self.get(PlacesStore, {});
			const row = self.liveQuery(store.repoLists.one, { thing }, { first: 1 });
			const repos = self.derive([row], ([{ rows }]) => rows[0]?.repos ?? []);
			const linkRow = self.liveQuery(store.links.one, { thing }, { first: 1 });
			const references = self.derive([linkRow], ([{ rows }]) => rows[0]?.references ?? []);
			const connections = self.derive([linkRow], ([{ rows }]) => rows[0]?.connections ?? []);
			const workstreamRow = self.liveQuery(store.workstreamLinks.one, { thing }, { first: 1 });
			const workstreams = self.derive([workstreamRow], ([{ rows }]) => rows[0]?.workstreams ?? []);

			const pageRow = self.liveQuery(store.pageLinks.one, { thing }, { first: 1 });
			const links = self.derive([pageRow], ([{ rows }]) => rows[0]?.links ?? []);
			const linksBut = (url: string) => links.value.filter((l) => l.url !== url);

			const setWorkstreams = async (all: WorkstreamLink[], ctx: Ctx<PiRoamPrincipal>): Promise<null> =>
				store.setWorkstreamLinks({ thing, workspace, workstreams: all }, ctx);

			const setLinks = async (
				change: { references?: RepoReference[]; connections?: RepoConnection[] },
				ctx: Ctx<PiRoamPrincipal>,
			): Promise<null> =>
				store.setLinks(
					{
						thing,
						workspace,
						references: change.references ?? [...references.value],
						connections: change.connections ?? [...connections.value],
					},
					ctx,
				);

			const sameLink = (a: RepoConnection, b: Omit<RepoConnection, "note">) =>
				a.from === b.from && a.to === b.to && a.kind === b.kind;

			const change = async (fn: (all: readonly string[]) => string[], ctx: Ctx<PiRoamPrincipal>): Promise<null> =>
				store.setRepos({ thing, repos: fn(repos.value) }, ctx);

			const withRepo = (repo: string) => (all: readonly string[]) =>
				all.includes(repo) ? [...all] : [...all, repo];

			/** Refuses agents that may not use This device: anyone who writes to them could change the list through them. */
			const checkMayChange = async (ctx: Ctx<PiRoamPrincipal>): Promise<void> => {
				if (caller.kind === "agent" && !(await mayUseThisDevice(workspace, caller, ctx))) {
					throw invalid("args", "Only an Editor changes this workstream's repos. Ask one to do it on its page.");
				}
			};

			/** Clones `repo` for someone who may use This device; for others, whose agents work elsewhere, `""`. */
			const cloned = async (repo: string, ctx: Ctx<PiRoamPrincipal>): Promise<string> =>
				(await mayUseThisDevice(workspace, caller, ctx)) ? cloneRepo(repo) : "";

			return {
				repos: () => repos,
				references: () => references,
				connections: () => connections,
				workstreams: () => workstreams,
				links: () => links,
				referLink: async (link, ctx) =>
					store.setPageLinks({ thing, workspace, links: [...linksBut(link.url), link] }, ctx),
				unreferLink: async ({ url }, ctx) => store.setPageLinks({ thing, workspace, links: linksBut(url) }, ctx),
				referWorkstream: async (link, ctx) => {
					if (
						link.workstream === workspace ||
						(await store.kindOf({ workspace: link.workstream }, ctx)) !== "workstream"
					) {
						throw invalid("args", `Not another workstream: ${link.workstream}`);
					}

					const rest = workstreams.value.filter((w) => w.workstream !== link.workstream);

					return setWorkstreams([...rest, link], ctx);
				},
				unreferWorkstream: async ({ workstream }, ctx) =>
					setWorkstreams(
						workstreams.value.filter((w) => w.workstream !== workstream),
						ctx,
					),
				refer: async ({ repo: given, reason }, ctx) => {
					const repo = identityOf(given);

					if (repo === undefined) {
						throw invalid("args", `Not a repo URL or host/owner/repo: ${given}`);
					}

					const path = await cloned(repo, ctx);
					const rest = references.value.filter((r) => r.repo !== repo);
					await setLinks({ references: [...rest, { repo, reason }] }, ctx);

					return path;
				},
				unrefer: async ({ repo }, ctx) =>
					setLinks({ references: references.value.filter((r) => r.repo !== repo) }, ctx),
				connect: async (link, ctx) =>
					setLinks({ connections: [...connections.value.filter((c) => !sameLink(c, link)), link] }, ctx),
				disconnect: async (link, ctx) =>
					setLinks({ connections: connections.value.filter((c) => !sameLink(c, link)) }, ctx),
				setLinks: async (wanted, ctx) => setLinks(wanted, ctx),
				add: async ({ repo }, ctx) => {
					await checkMayChange(ctx);

					return change(withRepo(repo), ctx);
				},
				remove: async ({ repo }, ctx) => {
					await checkMayChange(ctx);

					return change((all) => all.filter((r) => r !== repo), ctx);
				},
				local: async ({ query }, ctx) => {
					if (!(await mayUseThisDevice(workspace, caller, ctx))) {
						return caller.kind === "person" ? reposInSandboxes(workspace, repos.value, caller, ctx) : [];
					}

					const q = query.toLowerCase();

					const found = (await localRepos()).filter((r) => r.identity.toLowerCase().includes(q));

					// A search (the Repos page) answers the first 30; no query, every local repo (the prompt's folders).
					return q === "" ? found : found.slice(0, 30);
				},
				remote: async ({ query }, ctx) => {
					await checkThisDevice(workspace, caller, ctx);

					return remoteRepos(query);
				},
				offered: async ({ query }, ctx) => ({
					device: await mayUseThisDevice(workspace, caller, ctx),
					sources: query.length < 2 ? [] : await offeredRepos(sources.value, query, ctx),
				}),
				clone: async ({ repo: given }, ctx) => {
					await checkMayChange(ctx);
					const repo = identityOf(given);

					if (repo === undefined) {
						throw invalid("args", `Not a repo URL or host/owner/repo: ${given}`);
					}

					const path = await cloned(repo, ctx);
					await change(withRepo(repo), ctx);

					return path;
				},
			};
		},
	});

	thingServer(host, IndexKind, {
		implement: ({ thing, workspace: here, caller, self }) => {
			const runtime = self.registry(ServerRuntime);
			keepRoot(runtime);
			const store = self.get(PlacesStore, {});

			return {
				startRules: async (_args, ctx) => runtime.value.host.root(async (root) => startRules(here, ctx, root), ctx),
				letParticipants: async ({ on }, ctx) => {
					const things = await ctx.get(Things, {});
					const answer = await things.answerOf({ workspace: here, thing, callerKey: callerKeyOf(caller) }, ctx);

					if (answer?.ticks.includes("people") !== true) {
						throw forbidden("Only an Admin here says who can start sessions.");
					}

					if ((await store.kindOf({ workspace: here }, ctx)) === "") {
						throw invalid("args", "Only a profile or workstream says who can start sessions in it.");
					}

					return store.letParticipants({ workspace: here, on }, ctx);
				},
				startSession: async ({ repos }, ctx) => {
					if (caller.kind !== "person") {
						throw invalid("args", "Only a person starts a session this way.");
					}

					return {
						session: await runtime.value.host.root(async (root) => startFor(here, repos, root), ctx),
					};
				},
				search: async ({ query }, ctx) => {
					const words = query
						.toLowerCase()
						.split(/\s+/)
						.filter((w) => w !== "");

					return (await visibleWorkstreams(store, ctx))
						.filter((w) => {
							const text = [w.name, w.path, ...w.repos, w.memory, w.configFolder].join("\n").toLowerCase();

							return words.every((word) => text.includes(word));
						})
						.map((w) => ({ ...w, memory: w.memory.slice(0, 400) }))
						.slice(0, 20);
				},
				detail: async ({ workstream }, ctx) => {
					const found = (await visibleWorkstreams(store, ctx)).find((w) => w.workstream === workstream);

					if (found === undefined) {
						throw invalid("args", `No workstream ${workstream} you may see.`);
					}

					return found;
				},
				around: async ({ repos }, ctx) => around(store, await store.reposPlace({ thing: repos }, ctx), ctx),
				graph: async (_args, ctx) => graphOf(await visibleRows(store, ctx), store, ctx),
				place: async ({ workspace }, ctx) => {
					const rows = await visibleRows(store, ctx);
					const row = rows.find((r) => r.workspace === workspace);

					if (row === undefined) {
						throw invalid("args", `No profile or workstream ${workspace} you may see.`);
					}

					const at = await store.thingsAt({ workspace }, ctx);

					return {
						kind: row.kind,
						path: pathIn(rows, workspace),
						fileId: at.fileId,
						configFolder: row.configFolder,
						config: at.config,
						memory: at.memory,
						repos: at.repos,
					};
				},
				layers: async ({ workspace }, ctx) => configLayers(store, workspace, ctx),
				importFolder: async ({ folder, parent }, ctx) => {
					await checkThisDevice(here, caller, ctx);
					const things = await ctx.get(Things, {});

					try {
						return await importFolder({ folder, parent: parent as WorkspaceId }, { things, store }, ctx);
					} catch (error) {
						throw invalid("args", error instanceof Error ? error.message : String(error));
					} finally {
						things.release();
					}
				},
				exportPlace: async ({ workspace, folder, memory }, ctx) => {
					await checkThisDevice(here, caller, ctx);

					try {
						return { folders: await exportPlace({ workspace, folder, memory: memory ?? false }, store, ctx) };
					} catch (error) {
						throw invalid("args", error instanceof Error ? error.message : String(error));
					}
				},
			};
		},
	});
});

type StoreRef = Reference<typeof PlacesStore>;

/** Keeps the server's root (read at the call), for what only the server may read (`modelChoice`). */
function keepRoot(runtime: { readonly value: { readonly host: Pick<Host<PiRoamPrincipal>, "root"> } }): void {
	server.host = { root: async (fn, ctx) => runtime.value.host.root(fn, ctx) };
}

type RepoReference = Static<typeof RepoReferenceSchema>;

type RepoConnection = Static<typeof RepoConnectionSchema>;

type WorkstreamLink = Static<typeof WorkstreamLinkSchema>;

/**
 * Every place the caller may see, with its live name and parent (renames and moves show at once): where a person is
 * present; for a session's agents, who are present only in their session, every place outside a Private one and every
 * place their session sits in.
 */
async function visibleRows(store: StoreRef, ctx: Ctx<PiRoamPrincipal>) {
	const rows = await store.all({}, ctx);
	const { principal } = ctx;

	if (principal?.kind === "worker" && server.host !== undefined) {
		return server.host.root(async (root) => agentRows(rows, principal.session, root), ctx);
	}

	const live = await Promise.all(rows.map(async (row) => livePlace(row.workspace, ctx)));

	return rows.flatMap((row, i) => {
		const now = live[i];

		return now === undefined ? [] : [{ ...row, name: now.name, parent: now.parent }];
	});
}

/** The places a session's agents may see (read as the server): those outside any Private one, and those above them. */
async function agentRows<R extends { readonly workspace: string }>(
	rows: readonly R[],
	session: string,
	root: Ctx<PiRoamPrincipal>,
) {
	const live = new Map<string, Awaited<ReturnType<typeof livePlace>>>();

	await Promise.all(
		rows.map(async (row) => {
			live.set(row.workspace, await livePlace(row.workspace, root));
		}),
	);

	const above = new Set<string>();

	for (let at = (await livePlace(session, root))?.parent ?? ""; at !== "" && above.size < 50; ) {
		above.add(at);
		at = live.get(at)?.parent ?? (await livePlace(at, root))?.parent ?? "";
	}

	const open = (workspace: string): boolean => {
		for (let at = live.get(workspace), n = 0; at !== undefined && n < 50; at = live.get(at.parent), n++) {
			if (at.private) {
				return false;
			}
		}

		return true;
	};

	return rows.flatMap((row) => {
		const now = live.get(row.workspace);

		return now === undefined || !(above.has(row.workspace) || open(row.workspace))
			? []
			: [{ ...row, name: now.name, parent: now.parent }];
	});
}

async function visibleWorkstreams(store: StoreRef, ctx: Ctx<PiRoamPrincipal>) {
	return summaries(await visibleRows(store, ctx));
}

/**
 * The workstreams around `workstream` the caller may see: those it sits inside (outermost first), every one inside it
 * (depth first), those it references, and any other that connects with it, each with its repos, references and
 * connections.
 */
async function around(store: StoreRef, workstream: string, ctx: Ctx<PiRoamPrincipal>) {
	const rows = await visibleRows(store, ctx);
	const byId = new Map(rows.map((r) => [r.workspace, r]));
	const graph = await graphOf(rows, store, ctx);
	// A session may hold Repos from a place that is no workstream, which the graph doesn't have.
	const references = await store.allWorkstreamLinks({}, ctx);
	const referenced = references.find((l) => l.workspace === workstream)?.workstreams ?? [];

	const neighbour = async (workspace: string, reason: string) => {
		const row = byId.get(workspace);

		if (row?.kind !== "workstream") {
			return [];
		}

		const links = await store.linksAt({ workspace }, ctx);

		return [
			{
				workstream: workspace,
				name: row.name,
				path: pathIn(rows, workspace),
				repos: [...row.repos],
				references: [...links.references],
				connections: [...links.connections],
				links: [...(await store.pageLinksAt({ workspace }, ctx))],
				reason,
			},
		];
	};

	const outerIds: string[] = [];

	for (let at = byId.get(byId.get(workstream)?.parent ?? ""); at !== undefined && outerIds.length < 50; ) {
		outerIds.unshift(at.workspace);
		at = byId.get(at.parent);
	}

	const innerIds: string[] = [];

	const visit = (parent: string): void => {
		for (const row of rows.filter((r) => r.parent === parent && r.kind === "workstream")) {
			if (!innerIds.includes(row.workspace) && innerIds.length < 200) {
				innerIds.push(row.workspace);
				visit(row.workspace);
			}
		}
	};

	if (byId.has(workstream)) {
		visit(workstream);
	}

	const all = async (list: readonly { id: string; reason: string }[]) =>
		(await Promise.all(list.map(async ({ id, reason }) => neighbour(id, reason)))).flat();

	const told = new Set([...outerIds, ...innerIds, ...referenced.map((w) => w.workstream)]);

	const connected = joinsAt(workstream, joinsOf(graph))
		.filter(({ other }) => !told.has(other))
		.map(async ({ other, joins }) =>
			(await neighbour(other, joins.find((j) => j.from === other)?.reason ?? "")).map((n) => ({
				...n,
				connections: joins.flatMap((j) => j.connections),
			})),
		);

	return {
		outer: await all(outerIds.map((id) => ({ id, reason: "" }))),
		inner: await all(innerIds.map((id) => ({ id, reason: "" }))),
		referenced: await all(referenced.map((w) => ({ id: w.workstream, reason: w.reason }))),
		connected: (await Promise.all(connected)).flat(),
	};
}

/** `rows` with what connects each to others. */
async function graphOf(
	rows: Awaited<ReturnType<typeof visibleRows>>,
	store: StoreRef,
	ctx: Ctx<PiRoamPrincipal>,
): Promise<PlaceNode[]> {
	const links = new Map((await store.allLinks({}, ctx)).map((l) => [l.workspace, l.connections]));
	const referenced = new Map((await store.allWorkstreamLinks({}, ctx)).map((l) => [l.workspace, l.workstreams]));

	return rows.map(({ workspace, kind, parent, name, repos }) => ({
		workspace,
		kind,
		parent,
		name,
		repos: [...repos],
		connections: [...(links.get(workspace) ?? [])],
		workstreams: [...(referenced.get(workspace) ?? [])],
	}));
}

/** "Global → Work → kms" for `workspace` among `rows`. */
function pathIn(rows: readonly { workspace: string; parent: string; name: string }[], workspace: string): string {
	const byId = new Map(rows.map((r) => [r.workspace, r]));
	const names: string[] = [];

	for (let at = byId.get(workspace); at !== undefined && names.length < 50; at = byId.get(at.parent)) {
		names.unshift(at.name);
	}

	return ["Global", ...names].join(" → ");
}

/** Runs `fn` with the store, released after. */
async function withStore<T>(
	ctx: Ctx<PiRoamPrincipal>,
	fn: (store: Awaited<ReturnType<typeof getStore>>) => Promise<T>,
): Promise<T> {
	const store = await getStore(ctx);

	try {
		return await fn(store);
	} finally {
		store.release();
	}
}

async function getStore(ctx: Ctx<PiRoamPrincipal>) {
	return ctx.get(PlacesStore, {});
}

/** Applies the place's `place.json`, if it has a config folder; its report kept on the config. */
async function applyAt(workspace: WorkspaceId, ctx: Ctx<PiRoamPrincipal>): Promise<void> {
	await withStore(ctx, async (store) => {
		const [config] = await store.configAt({ workspace }, ctx);

		if (config === undefined) {
			return;
		}

		const things = await ctx.get(Things, {});

		try {
			const report = await applyPlaceFile({ workspace, folder: config.folder }, { things, store }, ctx);
			await store.setReport({ thing: config.thing, report }, ctx);
		} finally {
			things.release();
		}
	});
}

/**
 * Applies the place's `place.json` again when its `instructions.md` changed since the last apply (checked each time a
 * session's prompt is built), so the Instructions item it keeps follows the file. As the server: the item is the plugin's.
 */
async function keepInstructions(
	store: StoreRef,
	workspace: WorkspaceId,
	text: string,
	ctx: Ctx<PiRoamPrincipal>,
): Promise<void> {
	const item = instructionsItem(text, (await livePlace(workspace, ctx))?.name ?? "instructions.md");

	const kept = (await store.managedOf({ workspace }, ctx)).find((row) =>
		row.key.startsWith(`${workspace}:instructions:`),
	);

	if ((item === undefined ? undefined : fingerprintOf(item)) === kept?.fingerprint || server.host === undefined) {
		return;
	}

	await server.host.root(async (root) => applyAt(workspace, root), ctx);
}

/** Every place with a config folder from the top down to `workspace`, each with what its folder gives. */
async function configLayers(store: StoreRef, workspace: string, ctx: Ctx<PiRoamPrincipal>) {
	const rows = await visibleRows(store, ctx);
	const chain: (typeof rows)[number][] = [];

	for (let at = rows.find((r) => r.workspace === workspace); at !== undefined && chain.length < 50; ) {
		chain.unshift(at);
		const parent = at.parent;
		at = rows.find((r) => r.workspace === parent);
	}

	return Promise.all(
		chain
			.filter((row) => row.configFolder !== "")
			.map(async (row) => {
				const folder = row.configFolder;
				const read = async <T>(fn: () => Promise<T>, none: T): Promise<T> => fn().catch(() => none);
				const placeJson = await read(async () => (await readPlaceJson(folder)) ?? "", "");

				const { workspace: at } = row;

				const given =
					row.kind === "profile"
						? parsePlaceFile(placeJson === "" ? "{}" : placeJson).meta
						: {
								...(await store.linksAt({ workspace: at }, ctx)),
								links: await store.pageLinksAt({ workspace: at }, ctx),
							};

				return {
					workspace: row.workspace,
					name: row.name,
					kind: row.kind,
					here: row.workspace === workspace,
					instructions: await read(async () => readInstructions(folder), ""),
					skills: await read(async () => readSkills(folder), []),
					references: [...given.references],
					links: [...given.links],
					connections: [...given.connections],
				};
			}),
	);
}

/** A profile's `place.json` references, each repo with its local folder (`""`: not here), and connections. */
async function profileLinks(folder: string): Promise<{
	references: { repo: string; reason: string; path: string }[];
	links: WantedLink[];
	connections: RepoConnection[];
}> {
	const text = await readPlaceJson(folder);

	const { references, links, connections } = parsePlaceFile(text ?? "{}").meta;

	const local = references.length === 0 ? [] : await localRepos().catch(() => []);

	return {
		references: references.map((r) => ({ ...r, path: local.find((l) => l.identity === r.repo)?.path ?? "" })),
		links: [...links],
		connections: [...connections],
	};
}

/** Refuses a config folder from someone who may not read This device's files themselves. */
async function checkConfigFolder(
	workspace: WorkspaceId,
	folder: string | undefined,
	who: Parameters<typeof checkThisDevice>[1],
	ctx: Ctx<PiRoamPrincipal>,
): Promise<void> {
	if (folder !== undefined && folder !== "") {
		await checkThisDevice(workspace, who, ctx);
	}
}

/** A place's own config: its config folder (the one source of its instructions), else an Instructions item. */
function startThings(input: { readonly configFolder?: string; readonly instructions?: string }): WorkspaceThing[] {
	const folder = input.configFolder ?? "";

	return folder === ""
		? [{ kind: InstructionsKind, name: "Instructions", input: { text: input.instructions ?? "" }, fixed: false }]
		: [{ kind: ConfigKind, name: "Config folder", input: { folder }, fixed: true }];
}

/**
 * Session defaults starting in the first of `repos` that is local, in the sandbox of the defaults above if they have
 * one; none when no repo is local (the defaults above apply).
 */
async function startDefaults(
	parent: WorkspaceId,
	repos: readonly string[],
	by: Source,
	ctx: Ctx<PiRoamPrincipal>,
): Promise<SessionDefaults | undefined> {
	if (repos.length === 0 || !(await mayUseThisDevice(parent, by, ctx))) {
		return undefined;
	}

	const local = await localRepos().catch(() => []);
	const first = repos.map((repo) => local.find((l) => l.identity === repo)).find((l) => l !== undefined);

	if (first === undefined) {
		return undefined;
	}

	const device = (await ctx.get(OneThing, { kind: ThisDevice.name })).thing.value as MachineId;

	if (device === "") {
		return undefined;
	}

	const above = await nearestDefaults(parent, ctx);
	const usual = above.location?.kind === "folder" ? above.location.location.machine : above.location?.machine;
	const machine = usual !== undefined && (await isSandbox(parent, usual, ctx)) ? usual : device;

	return {
		model: above.model,
		location: {
			kind: "folder",
			location: await placedLocation(parent, { machine, folder: first.path }, ctx),
		},
		shared: above.shared,
		opensWith: above.opensWith,
	};
}
