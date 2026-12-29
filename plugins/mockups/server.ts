// The plugin on the server: the mockups, what is live on them, and the empty frame a screen is drawn in.
import {
	type Caller,
	type Ctx,
	callerKeyOf,
	constant,
	contribute,
	defineFacet,
	forbidden,
	type PiRoamPrincipal,
} from "@earendil-works/pi-roam/v1";
import { Http, thingServer } from "@earendil-works/pi-roam/v1/server";
import { type Author, FRAME, MockupKind, ROAM } from "./contract.ts";
import { mockupsPlugin } from "./plugin.ts";
import { FRAME_HEADERS, FRAME_PAGE } from "./src/frame-page.ts";
import { hereOn, MockupLive, serveLive } from "./src/live.ts";
import { roamKit } from "./src/roam-kit.ts";
import { MockupStore, serveStore } from "./src/store.ts";

const ROWS = { first: 1000 };

export default defineFacet((host) => {
	serveStore(host);
	serveLive(host);

	thingServer(host, MockupKind, {
		making: async ({ thing: mockup }, ctx) => {
			await (await ctx.get(MockupStore, {})).make({ mockup }, ctx);
		},
		deleted: async (mockup, ctx) => {
			await (await ctx.get(MockupStore, {})).drop({ mockup }, ctx);
		},
		implement: ({ thing: mockup, workspace, caller, self }) => {
			const store = self.get(MockupStore, {});
			const live = self.get(MockupLive, { workspace, mockup });
			const key = callerKeyOf(caller);
			const of = { mockup };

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
				comments: () =>
					self.derive([self.liveQuery(store.comments.of, of, ROWS)], ([{ rows }]) => rows.map(({ data }) => data)),
				picks: () =>
					self.derive([self.liveQuery(store.picks.of, of, ROWS)], ([{ rows }]) => rows.map(({ data }) => data)),
				busy: () => live.busy,
				here: () => hereOn(host, self, mockup),
				me: () => constant<string>(key),
				motion: () => live.motion,
				move: async ({ tab, moving }, ctx) => live.move({ tab, key, moving }, ctx),
				source: async (args, ctx) => store.source({ ...of, ...args }, ctx),
				comment: async (args, ctx) => store.comment({ ...of, ...args, by: authorOf(caller, ctx) }, ctx),
				reply: async (args, ctx) => store.reply({ ...of, ...args, by: authorOf(caller, ctx) }, ctx),
				resolve: async (args, ctx) => store.resolve({ ...of, ...args }, ctx),
				note: async (args, ctx) => store.note({ ...of, ...args, by: authorOf(caller, ctx) }, ctx),
				removeNote: async (args, ctx) => store.removeNote({ ...of, ...args }, ctx),
				pick: async (args, ctx) => store.pick({ ...of, ...args, by: authorOf(caller, ctx) }, ctx),
				faults: async (args, ctx) => store.faults({ ...of, ...args }, ctx),
				draw: async (drawing, ctx) => {
					const screen = await store.draw({ ...of, drawing }, ctx);
					await live.finish({ screen: screen.id }, ctx);

					return screen;
				},
				removeScreen: async (args, ctx) => store.removeScreen({ ...of, ...args }, ctx),
				renamePage: async (args, ctx) => store.renamePage({ ...of, ...args }, ctx),
				removePage: async (args, ctx) => store.removePage({ ...of, ...args }, ctx),
				start: async (args, ctx) => live.start(args, ctx),
				hear: async (args, ctx) => {
					if (caller.kind !== "agent") {
						throw forbidden("Only a session's agents do this.");
					}

					return store.hear({ ...of, ...args }, ctx);
				},
			};
		},
	});

	contribute(host, mockupsPlugin.id("frames"), (self) => {
		self.contribute(Http, {
			csp: { "frame-src": ["'self'"] },
			routes: {
				[`GET ${FRAME}`]: {
					public: true,
					handler: async () => Promise.resolve({ kind: "html", body: FRAME_PAGE, headers: FRAME_HEADERS }),
				},
				[`GET ${ROAM}`]: {
					public: true,
					handler: async () => Promise.resolve({ kind: "json", value: { ...roamKit() } }),
				},
			},
		});
	});
});

function authorOf(caller: Caller, ctx: Ctx<PiRoamPrincipal>): Author {
	const name = ctx.principal?.kind === "person" ? ctx.principal.name : "Pi";

	return { key: callerKeyOf(caller), name, agent: caller.kind !== "person" };
}
