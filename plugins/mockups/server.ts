// The plugin on the server: the mockups, what is live on them, and the empty frame a screen is drawn in.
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
import { Http, ServerRuntime, thingServer } from "@earendil-works/pi-roam/v1/server";
import { type Author, Keeping, Talk } from "./artifacts/contract.ts";
import { FRAME, KIT, MockupKind, ROAM, type System, SystemKind } from "./contract.ts";
import { mockupsPlugin } from "./plugin.ts";
import { FRAME_HEADERS, FRAME_PAGE } from "./src/frame-page.ts";
import { FONTS, ICON_ALIASES, ICONS } from "./src/kit-files.generated.ts";
import { MockupLive, serveLive } from "./src/live.ts";
import { roamKit } from "./src/roam-kit.ts";
import { MockupStore, serveStore } from "./src/store.ts";
import { NO_STYLE, StyleStore, serveStyles } from "./src/style-store.ts";
import { styleFrom } from "./src/styling.ts";

const ROWS = { first: 1000 };
const ONE = { first: 1 };
const EMPTY: System = { about: "", scheme: "light", tokens: [], css: "", parts: [], rules: [], screens: [] };

export default defineFacet((host) => {
	serveStore(host);
	serveStyles(host);
	serveLive(host);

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

	thingServer(host, MockupKind, {
		making: async ({ thing: mockup }, ctx) => {
			await (await ctx.get(MockupStore, {})).make({ mockup }, ctx);
		},
		deleted: async (mockup, ctx) => {
			await (await ctx.get(MockupStore, {})).drop({ mockup }, ctx);
			await (await ctx.get(Keeping, { artifact: mockup })).end({}, ctx);
			await (await ctx.get(StyleStore, {})).drop({ mockup }, ctx);
		},
		implement: ({ thing: mockup, workspace, caller, self }) => {
			const store = self.get(MockupStore, {});
			const looks = self.get(StyleStore, {});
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
				style: () =>
					self.derive([self.liveQuery(looks.styles.of, of, ONE)], ([{ rows }]) => rows[0]?.data ?? NO_STYLE),
				checks: () =>
					self.derive([self.liveQuery(looks.checks.of, of, ROWS)], ([{ rows }]) => rows.map(({ data }) => data)),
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
				restyle: async (change, ctx) => {
					const style = await styleFrom(workspace, change, await looks.style(of, ctx), ctx);

					return looks.restyle({ ...of, style }, ctx);
				},
				asked: () => live.asked,
				drawing: async (args, ctx) => live.drawing(args, ctx),
				hand: async (args, ctx) => live.hand(args, ctx),
				check: async (args, ctx) => looks.check({ ...of, ...args }, ctx),
				picture: async (args, ctx) => looks.picture({ ...of, ...args }, ctx),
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

	// Comments from before Artifacts kept them.
	contribute(host, mockupsPlugin.id("hand-over"), (self) => {
		const runtime = self.registry(ServerRuntime);

		self.onLive(async (live) =>
			runtime.value.host.root(async (ctx) => {
				const store = await ctx.get(MockupStore, {});

				for (let old = await store.oldComments({}, ctx); old !== null; old = await store.oldComments({}, ctx)) {
					const { mockup, comments } = old;
					await (await ctx.get(Keeping, { artifact: mockup })).adopt({ comments }, ctx);
					await store.forgetComments({ mockup }, ctx);
				}
			}, live),
		);
	});

	contribute(host, mockupsPlugin.id("frames"), (self) => {
		self.contribute(Http, {
			csp: { "frame-src": ["'self'"] },
			routes: {
				[`GET ${FRAME}`]: {
					public: true,
					handler: async () => Promise.resolve({ kind: "html", body: FRAME_PAGE, headers: FRAME_HEADERS }),
				},
				[`GET ${KIT}`]: {
					public: true,
					handler: async () =>
						Promise.resolve({ kind: "json", value: { icons: ICONS, aliases: ICON_ALIASES, fonts: FONTS } }),
				},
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
