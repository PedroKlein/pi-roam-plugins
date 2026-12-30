// The scripted agent on the server, and what starts Guide's sessions in a person's place.
import {
	type Ctx,
	constant,
	contribute,
	type FacetHost,
	invalid,
	type PersonId,
	type PiRoamPrincipal,
	type SessionId,
	sessionOf,
	Workspace,
	type WorkspaceId,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import { type MachineId, ThisDevice } from "@earendil-works/pi-roam/v1/environments";
import type { ModelChoice } from "@earendil-works/pi-roam/v1/harness";
import { DEFAULT_PROMPT_CACHE, type ModelsRefreshedAt, PromptCache } from "@earendil-works/pi-roam/v1/providers";
import {
	makeThing,
	makeWorkspace,
	OneThing,
	ServerRuntime,
	Things,
	thingServer,
	workspaceServer,
} from "@earendil-works/pi-roam/v1/server";
import { ModelRows, modelInfo, modelRows, setPromptCache } from "@earendil-works/pi-roam/v1/server/providers";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import {
	CHAPTERS,
	CHAPTERS_ENV,
	type Chapter,
	GuideApp,
	Home,
	Run,
	SCRIPTED,
	SCRIPTED_PROVIDER,
	Stage,
	Step,
	Tour,
} from "../contract.ts";
import { guidePlugin } from "../plugin.ts";
import { MOCKUP, nameOf, type PluginId } from "./catalog.ts";
import { makePractice, removePractice } from "./device.ts";
import { isThere } from "./shelf.ts";
import { TOUR } from "./stops.ts";
import { Store } from "./store.ts";

type ServerCtx = Ctx<PiRoamPrincipal>;

const NAMES = { demo: "Practice", gateway: "Set up Gateway", places: "Set up Places" } as const;

/** Guide's place and its sessions open in Guide, not in the app the person comes from. */
const OPENS = { kind: "app", app: GuideApp } as const;

const PromptCacheValue = guidePlugin.thingValue(Stage, "prompt-cache", {
	version: 1,
	schema: PromptCache,
	empty: DEFAULT_PROMPT_CACHE,
});

const TourValue = guidePlugin.thingValue(Run, "tour", {
	version: 3,
	schema: Tour,
	empty: { kind: "demo", chapters: [] },
	migrate: (old) => old as Tour,
});

const StepValue = guidePlugin.thingValue(Run, "step", { version: 1, schema: Step, empty: "begin" });

const Models = guidePlugin.local("models", { version: 1, params: {}, members: { rows: ModelRows } });

/** Serves people's places, the scripted agent in each, and what marks a session as Guide's. */
export function serveStage(host: FacetHost<PiRoamPrincipal>): void {
	host.serve(Models, (_params, object) => ({ rows: modelRows(object, constant([modelInfo(SCRIPTED)])) }));

	workspaceServer(host, Home, {
		making: async ({ workspace, by }, ctx) => {
			if (by.kind === "person") {
				await (await ctx.get(Store, {})).putHome({ person: by.person, workspace }, ctx);
			}

			return { opensWith: OPENS, private: true, things: [{ kind: Stage, name: "Guide", input: {}, fixed: true }] };
		},
	});

	serveRuns(host);

	// Places made before Guide was where they open.
	contribute(host, guidePlugin.id("homes-open"), (self) => {
		const runtime = self.registry(ServerRuntime);

		self.onLive(async (live) =>
			runtime.value.host.root(async (ctx) => {
				for (const workspace of await (await ctx.get(Store, {})).homes({}, ctx)) {
					await openInGuide(workspace, ctx);
				}
			}, live),
		);
	});

	thingServer(host, Stage, {
		values: [PromptCacheValue],
		implement: ({ thing, workspace, caller, self }) => {
			const runtime = self.registry(ServerRuntime);
			const promptCache = PromptCacheValue.at(self, thing);

			const person = (): PersonId => {
				if (caller.kind !== "person") {
					throw invalid("args", "guide: a person starts it");
				}

				return caller.person;
			};

			const make = async (tour: Tour, model: ModelChoice, folder: string, ctx: ServerCtx): Promise<SessionId> => {
				const things = await ctx.get(Things, {});
				const by = { kind: "person", person: person() } as const;
				const machine = (await ctx.get(OneThing, { kind: ThisDevice.name })).thing.value as MachineId;

				const location =
					folder === "" ? {} : { location: { kind: "folder", location: { machine, folder } } as const };

				const { workspace: made } = await makeWorkspace(
					things,
					SessionWorkspace,
					{ workspace, name: NAMES[tour.kind], input: { model, shared: false, ...location }, by },
					ctx,
				);

				await openInGuide(made, ctx);
				await makeThing(things, Run, { workspace: made, name: "Guide", input: { tour, folder }, by }, ctx);

				return sessionOf(made);
			};

			return {
				info: constant({
					providerType: SCRIPTED_PROVIDER,
					providerName: "Guide",
					method: "api_key" as const,
					status: "signedIn" as const,
					catalog: { kind: "listed" as const },
				}),
				models: self.list("models", self.get(Models, {}).rows).value,
				authorize: async () =>
					Promise.resolve({
						auth: { apiKey: "none" },
						env: { [CHAPTERS_ENV]: JSON.stringify(chaptersOn(runtime.value)) },
					}),
				signInAgain: async () => Promise.reject(invalid("args", "guide: nothing to sign in to")),
				modelsRefreshedAt: constant<ModelsRefreshedAt>({ kind: "none" }),
				refreshModels: async () => Promise.reject(invalid("args", "guide: nothing to refresh")),
				promptCache: promptCache.value,
				setPromptCache: async (change, ctx) => setPromptCache(promptCache, change, ctx),
				demo: async (_args, given) =>
					runtime.value.host.root(async (ctx) => {
						if (!TOUR.some((id) => isOn(runtime.value, id))) {
							throw invalid("args", "guide: the tour needs one of the plugins it shows");
						}

						const chapters = chaptersOn(runtime.value);

						const folder = await makePractice();

						try {
							const model: ModelChoice = { provider: thing, model: SCRIPTED.id, thinking: "off" };
							const session = await make({ kind: "demo", chapters }, model, folder, ctx);

							// One the agent makes would open over the tour by itself.
							if (chapters.includes("mockups")) {
								await (await ctx.get(Things, {})).make(
									{
										kind: MOCKUP,
										workspace: session as string as WorkspaceId,
										name: "Sign-in page",
										input: {},
										by: { kind: "person", person: person() },
									},
									ctx,
								);
							}

							return session;
						} catch (error) {
							await removePractice(folder);
							throw error;
						}
					}, given),
				setUp: async ({ setup, model }, given) =>
					runtime.value.host.root(async (ctx) => make(setup, model, "", ctx), given),
			};
		},
	});
}

/** Leaves a place alone that is gone or that somebody chose something else for. */
async function openInGuide(workspace: WorkspaceId, ctx: ServerCtx): Promise<void> {
	if (!(await isThere(workspace, ctx))) {
		return;
	}

	const place = await ctx.get(Workspace, { workspace });

	if (place.info.value.opensWith === null) {
		await withTicks(place, "rename")?.setOpensWith({ opensWith: OPENS }, ctx);
	}
}

function serveRuns(host: FacetHost<PiRoamPrincipal>): void {
	thingServer(host, Run, {
		values: [TourValue, StepValue],
		making: async ({ thing, input: { tour, folder } }, ctx) => {
			await TourValue.start(thing, tour, ctx);
			await (await ctx.get(Store, {})).putFolder({ run: thing, folder }, ctx);
		},
		deleted: async (thing, ctx) => {
			const store = await ctx.get(Store, {});
			const folder = await store.folderOf({ run: thing }, ctx);

			if (folder !== null && folder !== "") {
				await removePractice(folder);
			}

			await store.dropFolder({ run: thing }, ctx);
		},
		implement: ({ thing, self }) => {
			const step = StepValue.at(self, thing);

			return {
				tour: () => TourValue.at(self, thing).value,
				step: () => step.value,
				reach: async ({ step: next }, ctx) => {
					await step.update(() => next, ctx);

					return null;
				},
			};
		},
	});
}

/** The chapters whose plugin is on. */
const chaptersOn = (runtime: ServerRuntime): Chapter[] => CHAPTERS.filter((chapter) => isOn(runtime, chapter));

const isOn = (runtime: ServerRuntime, id: PluginId): boolean =>
	runtime.plugins
		.rows()
		.all.some(
			({ manifest, verdict, switch: current }) =>
				manifest?.name === nameOf(id) &&
				verdict.kind === "chosen" &&
				current !== null &&
				(current.kind === "required" || current.on),
		);
