// Design systems, and how each artifact looks, for whoever may see it.
import type { FacetHost, PiRoamPrincipal } from "@earendil-works/pi-roam/v1";
import { thingServer } from "@earendil-works/pi-roam/v1/server";
import { SystemKind } from "../contract.ts";
import { Look } from "../share/looks.ts";
import { withOwnTicks } from "./access.ts";
import { EMPTY } from "./starters.ts";
import { NO_STYLE, StyleStore } from "./style-store.ts";
import { styleFrom } from "./styling.ts";

const ONE = { first: 1 };

export function serveLooks(host: FacetHost<PiRoamPrincipal>): void {
	thingServer(host, SystemKind, {
		making: async ({ thing: system, input }, ctx) => {
			await (await ctx.get(StyleStore, {})).makeSystem({ system, data: input.system }, ctx);
		},
		deleted: async (system, ctx) => {
			await (await ctx.get(StyleStore, {})).dropSystem({ system }, ctx);
		},
		implement: ({ thing: system, self }) => {
			const store = self.get(StyleStore, {});

			return {
				system: () =>
					self.derive([self.liveQuery(store.systems.of, { system }, ONE)], ([{ rows }]) => rows[0]?.data ?? EMPTY),
				write: async (changes, ctx) => store.writeSystem({ system, changes }, ctx),
				replace: async ({ system: data }, ctx) => store.replaceSystem({ system, data }, ctx),
			};
		},
	});

	host.serve(
		Look,
		({ workspace, artifact }, _principal, _admitted, self) => {
			const store = self.get(StyleStore, {});
			const of = { artifact };

			return {
				style: () =>
					self.derive([self.liveQuery(store.styles.of, of, ONE)], ([{ rows }]) => rows[0]?.data ?? NO_STYLE),
				restyle: async (change, ctx) => {
					const style = await styleFrom(workspace, change, await store.style(of, ctx), ctx);

					return store.restyle({ ...of, style }, ctx);
				},
			};
		},
		{ admit: withOwnTicks },
	);
}
