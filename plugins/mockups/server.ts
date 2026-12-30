// The plugin on the server: the mockups, what is live on them, and the empty frame a screen is drawn in.
import {
	type Caller,
	type Ctx,
	callerKeyOf,
	constant,
	contribute,
	defineFacet,
	forbidden,
	isChordError,
	type PersonId,
	type PiRoamPrincipal,
	Request,
	type RequestId,
} from "@earendil-works/pi-roam/v1";
import { Http, raiseAsServer, serveRequestTypes, Things, thingServer } from "@earendil-works/pi-roam/v1/server";
import {
	type Ask,
	Asked,
	type Author,
	FRAME,
	KIT,
	type MockupId,
	MockupKind,
	ROAM,
	type System,
	SystemKind,
} from "./contract.ts";
import { mockupsPlugin } from "./plugin.ts";
import { FRAME_HEADERS, FRAME_PAGE } from "./src/frame-page.ts";
import { FONTS, ICON_ALIASES, ICONS } from "./src/kit-files.generated.ts";
import { hereOn, MockupLive, serveLive } from "./src/live.ts";
import { roamKit } from "./src/roam-kit.ts";
import { MockupStore, serveStore } from "./src/store.ts";
import { NO_STYLE, StyleStore, serveStyles } from "./src/style-store.ts";
import { styleFrom } from "./src/styling.ts";
import { lineOf } from "./src/threads.ts";

const ROWS = { first: 1000 };
const ONE = { first: 1 };
const EMPTY: System = { about: "", scheme: "light", tokens: [], css: "", parts: [], rules: [], screens: [] };

export default defineFacet((host, facet) => {
	serveRequestTypes(facet, [Asked]);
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
			await settle(await (await ctx.get(MockupStore, {})).drop({ mockup }, ctx), ctx);
			await (await ctx.get(StyleStore, {})).drop({ mockup }, ctx);
		},
		implement: ({ thing: mockup, workspace, caller, self }) => {
			const store = self.get(MockupStore, {});
			const looks = self.get(StyleStore, {});
			const live = self.get(MockupLive, { workspace, mockup });
			const key = callerKeyOf(caller);
			const of = { mockup };

			/** Puts a question in the Inbox of each of those asked, and takes them back if `write` fails. */
			const asking = async (
				input: { readonly mockup: MockupId; readonly comment: string; readonly text: string },
				people: readonly { readonly person: PersonId; readonly name: string }[] = [],
				ctx: Ctx<PiRoamPrincipal>,
				write: (asks: Ask[]) => Promise<void>,
			): Promise<null> => {
				const asks: Ask[] = [];

				if (people.length === 0) {
					await write(asks);

					return null;
				}

				if (caller.kind !== "person") {
					throw forbidden("Only people ask each other here.");
				}

				const { person: asker } = caller;

				try {
					for (const { person, name } of people) {
						const theirs = callerKeyOf({ kind: "person", person });

						if (theirs !== key) {
							const { request } = await raiseAsServer(
								await ctx.get(Things, {}),
								Asked,
								{ workspace, input, why: "", by: { kind: "person", person: asker }, to: [person] },
								ctx,
							);

							asks.push({ person, name, key: theirs, request });
						}
					}

					await write(asks);
				} catch (error) {
					await settle(
						asks.map(({ request }) => request),
						ctx,
					);

					throw error;
				}

				return null;
			};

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
					self.derive(
						[self.liveQuery(store.comments.of, of, ROWS), self.liveQuery(store.asks.of, of, ROWS)],
						([{ rows }, { rows: asks }]) =>
							rows
								.map(({ data }) =>
									lineOf(
										data,
										asks.filter(({ comment }) => comment === data.id).map(({ ask }) => ask),
									),
								)
								.sort((a, b) => a.first.at - b.first.at),
					),
				picks: () =>
					self.derive([self.liveQuery(store.picks.of, of, ROWS)], ([{ rows }]) => rows.map(({ data }) => data)),
				busy: () => live.busy,
				here: () => hereOn(host, self, mockup),
				me: () => constant<string>(key),
				style: () =>
					self.derive([self.liveQuery(looks.styles.of, of, ONE)], ([{ rows }]) => rows[0]?.data ?? NO_STYLE),
				checks: () =>
					self.derive([self.liveQuery(looks.checks.of, of, ROWS)], ([{ rows }]) => rows.map(({ data }) => data)),
				cards: () => self.derive([self.liveQuery(store.cards.of, of, ROWS)], ([{ rows }]) => rows),
				motion: () => live.motion,
				move: async ({ tab, moving }, ctx) => live.move({ tab, key, moving }, ctx),
				source: async (args, ctx) => store.source({ ...of, ...args }, ctx),
				thread: async (args, ctx) => store.thread({ ...of, ...args }, ctx),
				comment: async ({ asks, ...args }, ctx) => {
					const question = { mockup, comment: args.id, text: args.text };

					return asking(question, asks, ctx, async (asked) => {
						await store.comment({ ...of, ...args, asks: asked, by: authorOf(caller, ctx) }, ctx);
					});
				},
				reply: async ({ asks, ...args }, ctx) => {
					const question = { mockup, comment: args.comment, text: args.text };

					return asking(question, asks, ctx, async (asked) => {
						const by = authorOf(caller, ctx);
						await settle(await store.reply({ ...of, ...args, asks: asked, by }, ctx), ctx, args.text);
					});
				},
				stopWaiting: async (args, ctx) => settle(await store.stopWaiting({ ...of, ...args }, ctx), ctx),
				resolve: async (args, ctx) => settle(await store.resolve({ ...of, ...args }, ctx), ctx),
				send: async (args, ctx) => {
					mustBeAgent(caller);

					return store.send({ ...of, ...args }, ctx);
				},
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
				removeScreen: async (args, ctx) => settle(await store.removeScreen({ ...of, ...args }, ctx), ctx),
				renamePage: async (args, ctx) => store.renamePage({ ...of, ...args }, ctx),
				removePage: async (args, ctx) => settle(await store.removePage({ ...of, ...args }, ctx), ctx),
				start: async (args, ctx) => live.start(args, ctx),
				leaveCard: async (_args, ctx) => store.leaveCard(of, ctx),
				hear: async (args, ctx) => {
					mustBeAgent(caller);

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

/**
 * Takes needless questions out of the Inbox, as far as the caller may: the one who asked takes theirs back, and the one
 * asked has answered with `text`. Nobody may do it for others: their form says that it is over.
 */
async function settle(requests: readonly RequestId[], ctx: Ctx<PiRoamPrincipal>, text?: string): Promise<null> {
	for (const request of requests) {
		try {
			const question = await ctx.get(Request, { request });

			if (question.withdraw !== undefined) {
				await question.withdraw({}, ctx);
			} else if (text === undefined) {
				await question.decline?.({}, ctx);
			} else {
				await question.answer?.({ answer: { text } }, ctx);
			}
		} catch (error) {
			if (!isChordError(error)) {
				throw error;
			}
		}
	}

	return null;
}

function mustBeAgent(caller: Caller): void {
	if (caller.kind !== "agent") {
		throw forbidden("Only a session's agents do this.");
	}
}

function authorOf(caller: Caller, ctx: Ctx<PiRoamPrincipal>): Author {
	const name = ctx.principal?.kind === "person" ? ctx.principal.name : "Pi";

	return { key: callerKeyOf(caller), name, agent: caller.kind !== "person" };
}
