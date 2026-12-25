// The plugin on the server: its store, the two workspace kinds (what each place is made with; `place.json` applied
// right after), the config, memory and repos kinds (kept in the store, so the index reads across places), the index
// and the tool switches.
import { type Ctx, defineFacet, invalid, type PiRoamPrincipal, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import { type MachineId, ThisDevice } from "@earendil-works/pi-roam/v1/environments";
import { switchesValue } from "@earendil-works/pi-roam/v1/harness";
import { InstructionsKind } from "@earendil-works/pi-roam/v1/prompt";
import { OneThing, Things, thingServer, type WorkspaceThing, workspaceServer } from "@earendil-works/pi-roam/v1/server";
import { placedLocation } from "@earendil-works/pi-roam/v1/server/environments";
import { serveToolSwitches } from "@earendil-works/pi-roam/v1/server/harness";
import { nearestDefaults } from "@earendil-works/pi-roam/v1/server/sessions";
import { type SessionDefaults, SessionDefaultsKind } from "@earendil-works/pi-roam/v1/sessions";
import {
	ConfigKind,
	IndexKind,
	MemoryKind,
	Profile,
	ReposKind,
	TOOL_SWITCHES,
	ToolsKind,
	Workstream,
} from "./contract.ts";
import { placesPlugin } from "./plugin.ts";
import { applyPlaceFile } from "./src/apply.ts";
import { identityOf } from "./src/identity.ts";
import { cloneRepo, localRepos, readInstructions, readSkills, remoteRepos } from "./src/machine.ts";
import { PlacesStore, serveStore } from "./src/store.ts";
import { summaries } from "./src/summaries.ts";

const ToolSwitches = placesPlugin.thingValue(ToolsKind, "switches", switchesValue(TOOL_SWITCHES));

export default defineFacet((host) => {
	serveStore(host);
	serveToolSwitches(host, ToolsKind, TOOL_SWITCHES, ToolSwitches);

	workspaceServer(host, Profile, {
		making: async ({ workspace, parent, name, input }, ctx) => {
			await withStore(ctx, async (store) => {
				if ((await store.kindOf({ workspace: parent }, ctx)) === "workstream") {
					throw invalid("args", "A profile can't live inside a workstream.");
				}

				await store.putPlace({ workspace, kind: "profile", parent, name }, ctx);
			});

			return { things: startThings(input) };
		},
		made: async ({ workspace }, ctx) => applyAt(workspace, ctx),
		workspaceGone: async (workspace, ctx) => {
			await withStore(ctx, async (store) => store.forget({ workspace }, ctx));
		},
	});

	workspaceServer(host, Workstream, {
		making: async ({ workspace, parent, name, input }, ctx) => {
			await withStore(ctx, async (store) => store.putPlace({ workspace, kind: "workstream", parent, name }, ctx));
			const repos = input.repos ?? [];
			const defaults = await startDefaults(parent, repos, ctx);

			const things: WorkspaceThing[] = [
				...startThings(input),
				{ kind: MemoryKind, name: "Memory", input: {}, fixed: true },
				{ kind: ReposKind, name: "Repos", input: { repos }, fixed: true },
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
		making: async ({ thing, workspace, input }, ctx) => {
			await withStore(ctx, async (store) => store.startConfig({ thing, workspace, folder: input.folder }, ctx));
		},
		implement: ({ thing, self }) => {
			const store = self.get(PlacesStore, {});
			const row = self.liveQuery(store.configs.one, { thing }, { first: 1 });
			const current = self.derive([row], ([{ rows }]) => rows[0] ?? null);

			return {
				folder: () => self.derive([current], ([r]) => r?.folder ?? ""),
				report: () => self.derive([current], ([r]) => r?.report ?? { at: 0, applied: [], problems: [] }),
				setFolder: async ({ folder }, ctx) => store.setFolder({ thing, folder }, ctx),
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
				prompt: async () => {
					const folder = current.value?.folder ?? "";

					return folder === ""
						? { instructions: "", skills: [] }
						: { instructions: await readInstructions(folder), skills: await readSkills(folder) };
				},
			};
		},
	});

	thingServer(host, MemoryKind, {
		making: async ({ thing, workspace }, ctx) => {
			await withStore(ctx, async (store) => store.startMemory({ thing, workspace }, ctx));
		},
		implement: ({ thing, self }) => {
			const store = self.get(PlacesStore, {});
			const row = self.liveQuery(store.memories.one, { thing }, { first: 1 });

			return {
				text: () => self.derive([row], ([{ rows }]) => rows[0]?.text ?? ""),
				set: async ({ text }, ctx) => store.setMemory({ thing, text }, ctx),
			};
		},
	});

	thingServer(host, ReposKind, {
		making: async ({ thing, workspace, input }, ctx) => {
			await withStore(ctx, async (store) => store.startRepos({ thing, workspace, repos: input.repos }, ctx));
		},
		implement: ({ thing, self }) => {
			const store = self.get(PlacesStore, {});
			const row = self.liveQuery(store.repoLists.one, { thing }, { first: 1 });
			const repos = self.derive([row], ([{ rows }]) => rows[0]?.repos ?? []);

			const change = async (fn: (all: readonly string[]) => string[], ctx: Ctx<PiRoamPrincipal>): Promise<null> =>
				store.setRepos({ thing, repos: fn(repos.value) }, ctx);

			const withRepo = (repo: string) => (all: readonly string[]) =>
				all.includes(repo) ? [...all] : [...all, repo];

			return {
				repos: () => repos,
				add: async ({ repo }, ctx) => change(withRepo(repo), ctx),
				remove: async ({ repo }, ctx) => change((all) => all.filter((r) => r !== repo), ctx),
				local: async ({ query }) => {
					const q = query.toLowerCase();

					return (await localRepos()).filter((r) => r.identity.toLowerCase().includes(q)).slice(0, 30);
				},
				remote: async ({ query }) => remoteRepos(query),
				clone: async ({ repo: given }, ctx) => {
					const repo = identityOf(given);

					if (repo === undefined) {
						throw invalid("args", `Not a repo URL or host/owner/repo: ${given}`);
					}

					const path = await cloneRepo(repo);
					await change(withRepo(repo), ctx);

					return path;
				},
			};
		},
	});

	thingServer(host, IndexKind, {
		implement: ({ self }) => {
			const store = self.get(PlacesStore, {});
			const all = async (ctx: Ctx<PiRoamPrincipal>) => summaries(await store.all({}, ctx));

			return {
				search: async ({ query }, ctx) => {
					const words = query
						.toLowerCase()
						.split(/\s+/)
						.filter((w) => w !== "");

					return (await all(ctx))
						.filter((w) => {
							const text = [w.name, w.path, ...w.repos, w.memory, w.configFolder].join("\n").toLowerCase();

							return words.every((word) => text.includes(word));
						})
						.map((w) => ({ ...w, memory: w.memory.slice(0, 400) }))
						.slice(0, 20);
				},
				detail: async ({ workstream }, ctx) => {
					const found = (await all(ctx)).find((w) => w.workstream === workstream);

					if (found === undefined) {
						throw invalid("args", `No workstream ${workstream}.`);
					}

					return found;
				},
			};
		},
	});
});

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

/** A place's own config: its config folder (the one source of its instructions), else an Instructions item. */
function startThings(input: { readonly configFolder?: string; readonly instructions?: string }): WorkspaceThing[] {
	const folder = input.configFolder ?? "";

	return folder === ""
		? [{ kind: InstructionsKind, name: "Instructions", input: { text: input.instructions ?? "" }, fixed: false }]
		: [{ kind: ConfigKind, name: "Config folder", input: { folder }, fixed: true }];
}

/** Session defaults starting in the first of `repos` that is local; none when none is (the defaults above apply). */
async function startDefaults(
	parent: WorkspaceId,
	repos: readonly string[],
	ctx: Ctx<PiRoamPrincipal>,
): Promise<SessionDefaults | undefined> {
	if (repos.length === 0) {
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

	return {
		model: above.model,
		location: {
			kind: "folder",
			location: await placedLocation(parent, { machine: device, folder: first.path }, ctx),
		},
		shared: above.shared,
		opensWith: above.opensWith,
	};
}
