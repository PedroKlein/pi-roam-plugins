// The plugin on the server: the explainers.
import { defineFacet, withTicks } from "@earendil-works/pi-roam/v1";
import { thingServer } from "@earendil-works/pi-roam/v1/server";
import { Keeping, Talk } from "./artifacts/contract.ts";
import { mustBeAgent } from "./artifacts/server.ts";
import { ExplainerKind } from "./contract.ts";
import { ExplainerStore, serveStore } from "./src/store.ts";

const ROWS = { first: 1000 };

export default defineFacet((host) => {
	serveStore(host);

	thingServer(host, ExplainerKind, {
		making: async ({ thing: explainer }, ctx) => {
			await (await ctx.get(ExplainerStore, {})).make({ explainer }, ctx);
		},
		deleted: async (explainer, ctx) => {
			await (await ctx.get(ExplainerStore, {})).drop({ explainer }, ctx);
			await (await ctx.get(Keeping, { artifact: explainer })).end({}, ctx);
		},
		implement: ({ thing: explainer, workspace, caller, self }) => {
			const store = self.get(ExplainerStore, {});
			const of = { explainer };

			return {
				round: () =>
					self.derive([self.liveQuery(store.explainers.of, of, ROWS)], ([{ rows }]) => rows[0]?.round ?? 1),
				pieces: () =>
					self.derive([self.liveQuery(store.pieces.of, of, ROWS)], ([{ rows }]) =>
						rows.map(({ data }) => data).sort((a, b) => a.place - b.place),
					),
				recordings: () =>
					self.derive([self.liveQuery(store.recordings.of, of, ROWS)], ([{ rows }]) =>
						rows.map(({ data }) => data),
					),
				cards: () => self.derive([self.liveQuery(store.cards.of, of, ROWS)], ([{ rows }]) => rows),
				source: async (args, ctx) => store.source({ ...of, ...args }, ctx),
				recording: async (args, ctx) => store.recording({ ...of, ...args }, ctx),
				faults: async (args, ctx) => store.faults({ ...of, ...args }, ctx),
				draw: async (drawing, ctx) => store.draw({ ...of, drawing }, ctx),
				record: async ({ recording, text }, ctx) => store.record({ ...of, data: recording, text }, ctx),
				removePiece: async (args, ctx) => {
					const { gone } = await store.removePiece({ ...of, ...args }, ctx);
					const talk = withTicks(await ctx.get(Talk, { workspace, artifact: explainer }), "edit");

					return talk === undefined ? null : talk.drop({ on: gone }, ctx);
				},
				leaveCard: async (_args, ctx) => store.leaveCard(of, ctx),
				hear: async (args, ctx) => {
					mustBeAgent(caller);

					return store.hear({ ...of, ...args }, ctx);
				},
			};
		},
	});
});
