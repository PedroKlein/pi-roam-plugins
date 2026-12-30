// The plugin on the server: the mockups, what is live on them, and Pi Roam's own pages.
import {
	type Caller,
	type Ctx,
	callerKeyOf,
	contribute,
	defineFacet,
	forbidden,
	type PiRoamPrincipal,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import { Http, thingServer } from "@earendil-works/pi-roam/v1/server";
import { type Author, Keeping, Talk } from "./artifacts/contract.ts";
import { MockupKind, ROAM } from "./contract.ts";
import { mockupsPlugin } from "./plugin.ts";
import { CheckStore, serveChecks } from "./src/checks.ts";
import { handOver } from "./src/hand-over.ts";
import { MockupLive, serveLive } from "./src/live.ts";
import { roamKit } from "./src/roam-kit.ts";
import { MockupStore, serveStore } from "./src/store.ts";

const ROWS = { first: 1000 };

export default defineFacet((host) => {
	serveStore(host);
	serveChecks(host);
	serveLive(host);
	handOver(host);

	thingServer(host, MockupKind, {
		making: async ({ thing: mockup }, ctx) => {
			await (await ctx.get(MockupStore, {})).make({ mockup }, ctx);
		},
		deleted: async (mockup, ctx) => {
			await (await ctx.get(MockupStore, {})).drop({ mockup }, ctx);
			await (await ctx.get(Keeping, { artifact: mockup })).end({}, ctx);
			await (await ctx.get(CheckStore, {})).drop({ mockup }, ctx);
		},
		implement: ({ thing: mockup, workspace, caller, self }) => {
			const store = self.get(MockupStore, {});
			const checks = self.get(CheckStore, {});
			const live = self.get(MockupLive, { workspace, mockup });
			const of = { mockup };

			/** What was said about screens goes with them. */
			const dropped = async (on: string[], ctx: Ctx<PiRoamPrincipal>): Promise<null> =>
				withTicks(await ctx.get(Talk, { workspace, artifact: mockup }), "edit")?.drop({ on }, ctx) ?? null;

			return {
				round: () => self.derive([self.liveQuery(store.rounds.of, of, ROWS)], ([{ rows }]) => rows[0]?.round ?? 1),
				pages: () =>
					self.derive([self.liveQuery(store.pages.of, of, ROWS)], ([{ rows }]) =>
						rows.toSorted((a, b) => a.place - b.place).map(({ data }) => data),
					),
				screens: () =>
					self.derive([self.liveQuery(store.screens.of, of, ROWS)], ([{ rows }]) =>
						rows.map(({ data }) => data).sort((a, b) => a.place - b.place),
					),
				notes: () =>
					self.derive([self.liveQuery(store.notes.of, of, ROWS)], ([{ rows }]) =>
						rows.map(({ data }) => data).sort((a, b) => a.at - b.at),
					),
				picks: () =>
					self.derive([self.liveQuery(store.picks.of, of, ROWS)], ([{ rows }]) => rows.map(({ data }) => data)),
				busy: () => live.busy,
				checks: () =>
					self.derive([self.liveQuery(checks.checks.of, of, ROWS)], ([{ rows }]) => rows.map(({ data }) => data)),
				cards: () => self.derive([self.liveQuery(store.cards.of, of, ROWS)], ([{ rows }]) => rows),
				source: async (args, ctx) => store.source({ ...of, ...args }, ctx),
				note: async (args, ctx) => store.note({ ...of, ...args, by: authorOf(caller, ctx) }, ctx),
				removeNote: async (args, ctx) => store.removeNote({ ...of, ...args }, ctx),
				pick: async (args, ctx) => store.pick({ ...of, ...args, by: authorOf(caller, ctx) }, ctx),
				faults: async (args, ctx) => store.faults({ ...of, ...args }, ctx),
				draw: async (drawing, ctx) => {
					const screen = await store.draw({ ...of, drawing }, ctx);
					await live.finish({ screen: screen.id }, ctx);

					return screen;
				},
				asked: () => live.asked,
				drawing: async (args, ctx) => live.drawing(args, ctx),
				hand: async (args, ctx) => live.hand(args, ctx),
				check: async (args, ctx) => checks.check({ ...of, ...args }, ctx),
				picture: async (args, ctx) => checks.picture({ ...of, ...args }, ctx),
				removeScreen: async ({ screen }, ctx) => {
					await store.removeScreen({ ...of, screen }, ctx);

					return dropped([screen], ctx);
				},
				renamePage: async (args, ctx) => store.renamePage({ ...of, ...args }, ctx),
				removePage: async (args, ctx) => dropped(await store.removePage({ ...of, ...args }, ctx), ctx),
				start: async (args, ctx) => live.start(args, ctx),
				leaveCard: async (_args, ctx) => store.leaveCard(of, ctx),
				hear: async (args, ctx) => {
					mustBeAgent(caller);

					return store.hear({ ...of, ...args }, ctx);
				},
			};
		},
	});

	contribute(host, mockupsPlugin.id("pages"), (self) => {
		self.contribute(Http, {
			routes: {
				[`GET ${ROAM}`]: {
					public: true,
					handler: async () => Promise.resolve({ kind: "json", value: { ...roamKit() } }),
				},
			},
		});
	});
});

function mustBeAgent(caller: Caller): void {
	if (caller.kind !== "agent") {
		throw forbidden("Only a session's agents do this.");
	}
}

function authorOf(caller: Caller, ctx: Ctx<PiRoamPrincipal>): Author {
	const name = ctx.principal?.kind === "person" ? ctx.principal.name : "Pi";

	return { key: callerKeyOf(caller), name, agent: caller.kind !== "person" };
}
