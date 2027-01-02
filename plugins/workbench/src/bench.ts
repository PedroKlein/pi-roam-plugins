// Each bench for the people and agents of its session. Its runs execute the plugin's code, so they take Work on This
// device, as a terminal would.
import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import {
	BACKGROUND_CONTEXT,
	type Ctx,
	contribute,
	type EpochMs,
	epochNow,
	type FacetHost,
	type Host,
	invalid,
	type PiRoamPrincipal,
	type SessionId,
	type Static,
	until,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import { ThisDevice } from "@earendil-works/pi-roam/v1/environments";
import { SessionModels } from "@earendil-works/pi-roam/v1/providers";
import { OneThing, ServerRuntime, Things, thingServer } from "@earendil-works/pi-roam/v1/server";
import { checkMachine, machineAnswer } from "@earendil-works/pi-roam/v1/server/environments";
import { type AskedModel, BenchKind, Folder, ModelAnswers, type Run, type Runs } from "../contract.ts";
import { workbenchPlugin } from "../plugin.ts";
import { manifestName, manifestTitle } from "./manifest.ts";
import type { Ask } from "./results.ts";
import { Runner } from "./runner.ts";
import { Store } from "./store.ts";

const MODELS_TOLD = 20;

const FolderValue = workbenchPlugin.thingValue(BenchKind, "folder", { version: 1, schema: Folder, empty: "/" });

export function serveBenches(host: FacetHost<PiRoamPrincipal>): void {
	const runner = new Runner();

	contribute(host, workbenchPlugin.id("runner"), (self) => {
		self.open(
			async () => Promise.resolve(runner),
			() => {
				runner.end();
			},
		);
	});

	thingServer(host, BenchKind, {
		values: [FolderValue],
		making: async ({ thing, input }, ctx) => {
			await FolderValue.start(thing, pluginFolder(input.folder), ctx);
		},
		deleted: async (bench, ctx) => {
			runner.stop(bench);
			await (await ctx.get(Store, {})).drop({ bench }, ctx);
		},
		implement: ({ thing: bench, workspace, caller, self }) => {
			const folder = FolderValue.at(self, bench).value;
			const title = self.derive([folder], ([now]) => manifestTitle(now));
			const store = self.get(Store, {});
			const runtime = self.registry(ServerRuntime);
			const things = self.get(Things, {});
			const device = self.get(OneThing, { kind: ThisDevice.name });
			const live = self.writable(runner.live(bench));
			const shown = self.derive([live], ([now]) => now);

			const runs = self.derive(
				[
					self.liveQuery(
						store.rows.of,
						self.derive([], () => ({ bench })),
						{ first: 5 },
					),
				],
				([{ rows }]) => Object.assign({}, ...rows.map(({ result }) => result)) as Runs,
			);

			self.open(
				async () =>
					Promise.resolve(
						runner.watch((changed) => {
							if (changed === bench) {
								live.set(runner.live(bench));
							}
						}),
					),
				(stop) => {
					stop();
				},
			);

			const check = async (ctx: Ctx<PiRoamPrincipal>): Promise<void> => {
				const machine = device.thing.value;
				checkMachine(machine, caller, await machineAnswer(things, workspace, machine, caller, ctx));
			};

			const execute = async (run: Run, before: Runs): Promise<EpochMs> => {
				const { host: server, plugins, cacheDir } = runtime.value;
				const rows = plugins.rows().all;
				const name = manifestName(folder.value);

				const here = (wanted: string): string | undefined =>
					rows.find(({ manifest }) => manifest?.name === wanted)?.dir;

				const asks: readonly Ask[] = run.asks ?? before.agents?.result.asks ?? [];

				if (run.what === "agents" && asks.length === 0) {
					throw invalid("args", "Give requests to try: what a person would ask, and the tools it should use.");
				}

				const session = workspace as string as SessionId;
				const models = run.what === "agents" ? await modelsOf(server, session, run.models) : [];

				const {
					runs: result,
					pictures,
					at,
				} = await runner.run({
					bench,
					folder: folder.value,
					run,
					plugin: here(workbenchPlugin.name) ?? "",
					cache: join(cacheDir, "workbench"),
					installed: here(name),
					models: models.map(nameOf),
					asks: [...asks],
					onAsk: async (model, request) =>
						server.root(async (ctx) => {
							const asked = models.find((one) => nameOf(one) === model);

							return asked === undefined
								? undefined
								: (await askable(session, ctx)).answer({ model: asked, request }, ctx);
						}, BACKGROUND_CONTEXT),
				});

				// Kept also when the one who asked has left the page.
				await server.root(async (ctx) => {
					await (await ctx.get(Store, {})).keep({ bench, what: run.what, at, result, pictures }, ctx);
				}, BACKGROUND_CONTEXT);

				return at;
			};

			return {
				folder: () => folder,
				title: () => title,
				runs: () => runs,
				live: () => shown,
				run: async (run, ctx) => {
					await check(ctx);

					try {
						return { at: await execute(run, runs.value) };
					} catch (error) {
						return { at: epochNow(), failed: error instanceof Error ? error.message : String(error) };
					}
				},
				picture: async ({ id }, ctx) => store.picture({ bench, id }, ctx),
				link: async (_args, ctx) => {
					await check(ctx);

					return runner.link(bench);
				},
				screen: async ({ act }, ctx) => {
					await check(ctx);

					return runner.screen(bench, act);
				},
				stop: async (_args, ctx) => {
					await check(ctx);
					runner.stop(bench);

					return null;
				},
				compared: async (compared, ctx) => {
					const tried = runs.value.try;

					if (tried === undefined) {
						throw invalid("args", "Try the plugin first.");
					}

					await store.compare(
						{ bench, result: { try: { ...tried, result: { ...tried.result, compared } } } },
						ctx,
					);

					return null;
				},
			};
		},
	});
}

type Asked = Static<typeof AskedModel>;

const nameOf = ({ provider, model }: Asked) => `${provider}/${model}`;

/** The session's models meant by `names`, or its own, ready to answer. */
async function modelsOf(host: Host<PiRoamPrincipal>, session: SessionId, names: Run["models"]): Promise<Asked[]> {
	return host.root(async (ctx) => {
		const answers = await askable(session, ctx);

		if (names === undefined || names.length === 0) {
			const own = await answers.own({}, ctx);

			if (own === null) {
				throw invalid("args", "The session has no model. Choose one below its message box.");
			}

			return [own];
		}

		const rows = withTicks(await ctx.get(SessionModels, { workspace: session, agents: "own" }), "worker");

		if (rows !== undefined) {
			await until(rows.complete, (complete) => complete, ctx);
		}

		const offered = (await rows?.list({}, ctx)) ?? [];

		const all = offered.flatMap(({ provider, models }) =>
			models.map(({ model, name }) => ({ provider, model, name })),
		);

		const found = names.map((name) => ({ name, model: byName(all, name) }));
		const missing = found.flatMap(({ name, model }) => (model === undefined ? [name] : []));

		if (missing.length > 0) {
			const some = all.slice(0, MODELS_TOLD).map(({ name }) => name);
			throw invalid("args", `This session has no model ${missing.join(", ")}. It has ${some.join(", ")}.`);
		}

		const models = found.flatMap(({ model }) =>
			model === undefined ? [] : [{ provider: model.provider, model: model.model }],
		);

		await answers.load({ models }, ctx);

		return models;
	}, BACKGROUND_CONTEXT);
}

/** The nearest one wins, which comes last. */
function byName<T extends Asked & { readonly name: string }>(all: readonly T[], said: string): T | undefined {
	const plain = (name: string): string => name.toLowerCase().replaceAll(/[^a-z0-9.]+/g, " ");
	const wanted = plain(said);

	return (
		all.findLast((model) => plain(model.model) === wanted || plain(nameOf(model)) === wanted) ??
		all.findLast(({ name }) => plain(name) === wanted) ??
		all.findLast(({ model, name }) => plain(`${model} ${name}`).includes(wanted))
	);
}

async function askable(session: SessionId, ctx: Ctx<PiRoamPrincipal>) {
	const models = withTicks(await ctx.get(ModelAnswers, { session }), "ask");

	if (models === undefined) {
		throw invalid("args", "The session's models can't be reached.");
	}

	return models;
}

function pluginFolder(said: string): string {
	const folder = resolve(said.replace(/^~(?=\/|$)/, homedir()));

	if (!existsSync(join(folder, "plugin.json"))) {
		throw invalid("args", `${folder} holds no plugin.json. Give the folder of one plugin on this device.`);
	}

	return folder;
}
