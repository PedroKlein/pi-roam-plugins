// Which of the plugins run here, and what Guide looks up for an owner on this device.
import {
	allow,
	type Contract,
	type Ctx,
	constant,
	deny,
	type FacetHost,
	isChordError,
	type PiRoamPrincipal,
	type Static,
	type ThingId,
	until,
	Workspace,
	type WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import {
	admitOwner,
	callerOfPrincipal,
	OneThing,
	ServerRuntime,
	ThingKinds,
	Things,
} from "@earendil-works/pi-roam/v1/server";
import { Bench, type GatewayName, Shelf } from "../contract.ts";
import { guidePlugin } from "../plugin.ts";
import { GATEWAY, NEEDS, nameOf, PLUGINS, WEB } from "./catalog.ts";
import { folderOf, isHere, pictureOf } from "./device.ts";
import { Store } from "./store.ts";

type Name = Static<typeof GatewayName>;

const guideFolder = (runtime: ServerRuntime): string => {
	const row = runtime.plugins.rows().all.find(({ manifest }) => manifest?.name === guidePlugin.name);

	return row?.dir ?? "";
};

export function serveShelf(host: FacetHost<PiRoamPrincipal>): void {
	host.serve(
		Shelf,
		(_params, principal, _admitted, self) => {
			const runtime = self.registry(ServerRuntime);
			const store = self.get(Store, {});
			const kinds = self.registry(ThingKinds);
			const switches = self.follow(async (observer, ctx) => runtime.value.plugins.projection(observer, ctx));

			return {
				plugins: self.derive([switches], ([rows]) => {
					const known = new Map(rows.map((row) => [row.plugin as string, row.switch]));

					return PLUGINS.map((id) => {
						const current = known.get(nameOf(id));

						if (current === undefined) {
							return { id, state: "missing" as const };
						}

						return { id, state: current.kind === "required" || current.on ? ("on" as const) : ("off" as const) };
					});
				}),
				picture: async ({ id }) => pictureOf(id, guideFolder(runtime.value)),
				canSearch: async (_args, given) => {
					const contract = kinds.value.get(WEB)?.value.contract;

					return contract !== undefined && runtime.value.host.root(async (ctx) => canSearch(contract, ctx), given);
				},
				home: async (_args, ctx) => {
					const caller = callerOfPrincipal(principal);
					const workspace = caller.kind === "person" ? await store.homeOf({ person: caller.person }, ctx) : null;

					return workspace !== null && (await isThere(workspace, ctx)) ? workspace : null;
				},
			};
		},
		{
			admit: (_params, principal) =>
				constant(callerOfPrincipal(principal).kind === "person" ? allow({}) : deny("guide: for people")),
		},
	);
}

export function serveBench(host: FacetHost<PiRoamPrincipal>): void {
	host.serve(
		Bench,
		(_params, _principal, _admitted, self) => {
			const runtime = self.registry(ServerRuntime);
			const kinds = self.registry(ThingKinds);

			return {
				folder: async ({ id }) => folderOf(id, guideFolder(runtime.value)),
				check: async ({ id }) => {
					const folder = await folderOf(id, guideFolder(runtime.value));

					return Promise.all((NEEDS[id] ?? []).map(async (need) => ({ need, here: await isHere(need, folder) })));
				},
				names: async ({ thing }, given) => {
					const contract = kinds.value.get(GATEWAY)?.value.contract;

					return contract === undefined
						? []
						: runtime.value.host.root(async (ctx) => namesOf(contract, thing, ctx), given);
				},
			};
		},
		{ admit: admitOwner },
	);
}

interface WebRef {
	readonly keys?: { readonly value: readonly string[] };
	readonly settings?: { readonly value: { readonly providers: readonly { readonly use: string }[] } };
}

/** Reads Web's own thing by the `contract` its plugin registered, as no plugin may import another's. */
async function canSearch(contract: Contract, ctx: Ctx<PiRoamPrincipal>): Promise<boolean> {
	const workspace = await (await ctx.get(Things, {})).pi({}, ctx);
	const thing = await until((await ctx.get(OneThing, { kind: WEB })).thing, (id) => id !== "", ctx);
	const web = (await ctx.get(contract, { workspace, thing })) as WebRef;
	const keys = web.keys?.value ?? [];
	const providers = web.settings?.value.providers ?? [];

	return keys.length > 0 || providers.some(({ use }) => use === "searxng");
}

interface GatewayRef {
	readonly setup?: {
		readonly value: {
			readonly providers: readonly { readonly provider: string }[];
			readonly aliases: readonly {
				readonly alias: string;
				readonly models: readonly { readonly provider: string }[];
			}[];
		};
	};
}

async function namesOf(contract: Contract, thing: ThingId, ctx: Ctx<PiRoamPrincipal>): Promise<Name[]> {
	const workspace = await (await ctx.get(Things, {})).pi({}, ctx);
	const gateway = (await ctx.get(contract, { workspace, thing })) as GatewayRef;
	const { providers, aliases } = gateway.setup?.value ?? { providers: [], aliases: [] };

	return aliases.map(({ alias, models }) => ({
		alias,
		providers: providers.flatMap(({ provider }) =>
			models.some((model) => model.provider === provider) ? [provider] : [],
		),
	}));
}

/** Whether `workspace` is neither deleted nor in the archive. */
export async function isThere(workspace: WorkspaceId, ctx: Ctx<PiRoamPrincipal>): Promise<boolean> {
	try {
		await ctx.get(Workspace, { workspace });

		return true;
	} catch (error) {
		if (isChordError(error, "forbidden")) {
			return false;
		}

		throw error;
	}
}
