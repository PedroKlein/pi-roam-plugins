// What each gateway offers: an alias as a model, defined as the model its first provider runs it on. The definition
// follows the configuration, not the rests: a session's context window must not change each time a provider rests.
import {
	type Api,
	type Ctx,
	type EpochMs,
	type FacetHost,
	type JsonValue,
	type Model,
	method,
	obj,
	type PiRoamPrincipal,
	reportError,
	unknown,
} from "@earendil-works/pi-roam/v1";
import { ModelId, type ModelInfo, ModelsRefreshedAt, type ProviderId } from "@earendil-works/pi-roam/v1/providers";
import { ServerRuntime, Things } from "@earendil-works/pi-roam/v1/server";
import { ModelDefinitions, ModelRows, modelInfo, modelRows } from "@earendil-works/pi-roam/v1/server/providers";
import { GatewayId, GatewayKind, Setup } from "../contract.ts";
import { gatewayPlugin } from "../plugin.ts";
import { FileValue, followFile } from "./settings-file.ts";
import { candidates, EMPTY_SETUP } from "./setup.ts";

/** A gateway's configuration, kept with the thing. */
export const SetupValue = gatewayPlugin.thingValue(GatewayKind, "setup", {
	version: 1,
	schema: Setup,
	empty: EMPTY_SETUP,
});

/** A gateway's aliases as models: their rows, one's definition, and reading the providers' definitions again. */
export const GatewayModels = gatewayPlugin.local("models", {
	version: 1,
	params: { gateway: GatewayId },
	members: {
		rows: ModelRows,
		refreshedAt: ModelsRefreshedAt,
		definition: method(obj({ alias: ModelId }), unknown()),
		refresh: method(obj({})),
	},
});

/** Serves `GatewayModels` on `host`. */
export function serveGatewayModels(host: FacetHost<PiRoamPrincipal>): void {
	host.serve(GatewayModels, ({ gateway }, self) => {
		const setup = SetupValue.at(self, gateway);
		const file = FileValue.at(self, gateway);
		const sources = self.registry(ModelDefinitions);
		const runtime = self.registry(ServerRuntime);
		const things = self.get(Things, {});
		const infos = self.writable<ModelInfo[]>([]);
		const refreshedAt = self.writable<ModelsRefreshedAt>({ kind: "never" });
		let definitions: ReadonlyMap<ModelId, JsonValue> = new Map();
		let latest = 0;

		const defined = async (provider: ProviderId, model: ModelId, ctx: Ctx<PiRoamPrincipal>) => {
			const kind = await things.kindOf({ thing: provider }, ctx);

			return kind === null ? undefined : sources.value.get(kind)?.value.definition(provider, model, ctx);
		};

		const aliasOf = async (alias: ModelId, ctx: Ctx<PiRoamPrincipal>) => {
			for (const { provider, model } of candidates(setup.value.value, alias)) {
				const found = await defined(provider, model, ctx).catch((error: unknown) => {
					reportError(`gateway: the definition of ${model} (${provider})`, error, ctx);
				});

				if (found !== undefined) {
					const real = found as unknown as Model<Api>;

					return { ...real, id: alias, name: `${alias} (${real.name})` };
				}
			}

			return undefined;
		};

		const refresh = async (ctx: Ctx<PiRoamPrincipal>) => {
			const mine = ++latest;
			const found = await Promise.all(setup.value.value.aliases.map(async ({ alias }) => aliasOf(alias, ctx)));

			if (mine !== latest) {
				return;
			}

			const models = found.filter((model) => model !== undefined);
			definitions = new Map(models.map((model) => [model.id, model as unknown as JsonValue]));
			infos.set(models.map(modelInfo));
			refreshedAt.set({ kind: "refreshed", at: Date.now() as EpochMs });
		};

		self.open(
			async (context) => runtime.value.host.root(refresh, context),
			() => undefined,
		);

		let changed = Promise.withResolvers<unknown>();

		self.on(file.value, () => {
			changed.resolve(undefined);
			changed = Promise.withResolvers();
		});

		self.onLive(async (context) => {
			await followFile(
				{ gateway, setup, file, host: () => runtime.value.host },
				async () => changed.promise,
				context,
			);
		});

		self.on(setup.value, async (_change, ctx) => refresh(ctx));

		return {
			rows: modelRows(
				self,
				self.derive([infos], ([now]) => now),
			),
			refreshedAt: self.derive([refreshedAt], ([now]) => now),
			definition: async ({ alias }) => Promise.resolve(definitions.get(alias) ?? null),
			refresh: async (_args, ctx) => {
				await refresh(ctx);

				return null;
			},
		};
	});
}
