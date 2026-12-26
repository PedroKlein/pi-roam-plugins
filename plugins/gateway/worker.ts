// The gateway on a session's worker: its request code, over the gateways the session's agents hold, and their tools.
import { contribute, defineFacet, type KindName, type Provider } from "@earendil-works/pi-roam/v1";
import { thingHarness, thingTools } from "@earendil-works/pi-roam/v1/worker/harness";
import { ModelProviderCode, type ModelProviderRequests } from "@earendil-works/pi-roam/v1/worker/providers";
import { GatewayKind } from "./contract.ts";
import { gatewayPlugin } from "./plugin.ts";
import { gatewayProvider, type Router } from "./src/failover.ts";
import { gatewayTools } from "./src/tools.ts";

export default defineFacet((host, self) => {
	let routers: ReadonlyMap<string, Router> = new Map();
	let entryOf: (kind: KindName) => ModelProviderRequests | undefined = () => undefined;
	const loaded = new WeakMap<ModelProviderRequests, Promise<Provider>>();

	const code = async (kind: KindName): Promise<Provider> => {
		const entry = entryOf(kind);

		if (entry === undefined) {
			throw new Error(`gateway: no request code for ${kind}`);
		}

		const known = loaded.get(entry);

		if (known !== undefined) {
			return known;
		}

		const loading = entry.load();
		loaded.set(entry, loading);
		loading.catch(() => loaded.delete(entry));

		return loading;
	};

	contribute(host, gatewayPlugin.id("codes"), (object) => {
		const codes = object.registry(ModelProviderCode);
		entryOf = (kind) => codes.value.get(kind)?.value;
	});

	self.contribute(ModelProviderCode, [
		{
			kind: GatewayKind.name,
			load: async () => Promise.resolve(gatewayProvider({ router: (gateway) => routers.get(gateway), code })),
		},
	]);

	thingHarness(self, GatewayKind, (things) => {
		routers = new Map(
			things.flatMap(({ thing, ref }) => {
				const { route, report } = ref;

				return route === undefined || report === undefined ? [] : [[thing, { route, report }] as const];
			}),
		);

		return {};
	});

	thingTools(self, GatewayKind, {
		description:
			"Model gateways: aliases (heavy-1, light-2) that run on the first of several model providers able to answer.",
		tools: () => gatewayTools(),
	});
});
