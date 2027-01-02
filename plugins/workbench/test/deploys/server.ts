// The boards on the server.
import { arr, defineFacet } from "@earendil-works/pi-roam/v1";
import { thingServer } from "@earendil-works/pi-roam/v1/server";
import { BoardKind, Deploy } from "./contract.ts";
import { deploysPlugin } from "./plugin.ts";

const START: readonly Deploy[] = [{ app: "Checkout", waitsFor: "Ana" }, { app: "Stock service" }, { app: "Search" }];

const Deploys = deploysPlugin.thingValue(BoardKind, "deploys", { version: 1, schema: arr(Deploy), empty: [] });

export default defineFacet((host) => {
	thingServer(host, BoardKind, {
		values: [Deploys],
		making: async ({ thing }, ctx) => {
			await Deploys.start(thing, [...START], ctx);
		},
		implement: ({ thing, self }) => {
			const deploys = Deploys.at(self, thing);

			return {
				deploys: () => deploys.value,
				start: async ({ app, waitsFor }, ctx) => {
					await deploys.update((all) => [{ app, waitsFor }, ...all.filter((each) => each.app !== app)], ctx);

					return null;
				},
				approve: async ({ app }, ctx) => {
					await deploys.update((all) => all.map((each) => (each.app === app ? { app } : each)), ctx);

					return null;
				},
			};
		},
	});
});
