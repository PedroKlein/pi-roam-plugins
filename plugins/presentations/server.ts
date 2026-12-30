// The plugin on the server: the decks, and who presents them.
import {
	type Admit,
	allow,
	callerKeyOf,
	constant,
	defineFacet,
	deny,
	type FacetHost,
	forbidden,
	type PiRoamPrincipal,
	type Self,
	type Watchable,
	type WorkspaceId,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import { callerKey, Gives, thingServer } from "@earendil-works/pi-roam/v1/server";
import { type Author, Keeping, Talk } from "./artifacts/contract.ts";
import { mustBeAgent } from "./artifacts/server.ts";
import { type DeckId, DeckKind, Presenter } from "./contract.ts";
import { DeckLive, serveLive } from "./src/live.ts";
import { DeckStore, serveStore } from "./src/store.ts";

const ROWS = { first: 1000 };

export default defineFacet((host) => {
	serveStore(host);
	serveLive(host);
	host.serve(Presenter, () => ({}), { admit: mayPresent });

	thingServer(host, DeckKind, {
		making: async ({ thing: deck }, ctx) => {
			await (await ctx.get(DeckStore, {})).make({ deck }, ctx);
		},
		deleted: async (deck, ctx) => {
			await (await ctx.get(DeckStore, {})).drop({ deck }, ctx);
			await (await ctx.get(Keeping, { artifact: deck })).end({}, ctx);
		},
		implement: ({ thing: deck, workspace, caller, self }) => {
			const store = self.get(DeckStore, {});
			const live = self.get(DeckLive, { workspace, deck });
			const of = { deck };

			const about = self.derive(
				[self.liveQuery(store.decks.of, of, ROWS)],
				([{ rows }]) => rows[0]?.about ?? { round: 1, minutes: null },
			);

			const held = presenterOn(host, self, { workspace, deck });

			return {
				round: () => self.derive([about], ([now]) => now.round),
				minutes: () => self.derive([about], ([now]) => now.minutes),
				slides: () =>
					self.derive([self.liveQuery(store.slides.of, of, ROWS)], ([{ rows }]) =>
						rows.map(({ data }) => data).sort((a, b) => a.place - b.place),
					),
				busy: () => live.busy,
				cards: () => self.derive([self.liveQuery(store.cards.of, of, ROWS)], ([{ rows }]) => rows),
				presenting: () =>
					self.derive([held, live.shown], ([by, slide]) => (by === null || slide === null ? null : { by, slide })),
				source: async (args, ctx) => store.source({ ...of, ...args }, ctx),
				faults: async (args, ctx) => store.faults({ ...of, ...args }, ctx),
				go: async (args, ctx) => {
					if (held.value?.key !== callerKeyOf(caller)) {
						throw forbidden("Only who presents the deck moves the others through it.");
					}

					return live.go(args, ctx);
				},
				draw: async (drawing, ctx) => {
					const slide = await store.draw({ ...of, drawing }, ctx);
					await live.finish({ slide: slide.id }, ctx);

					return slide;
				},
				plan: async (args, ctx) => store.plan({ ...of, ...args }, ctx),
				removeSlide: async ({ slide }, ctx) => {
					await store.removeSlide({ ...of, slide }, ctx);

					return (
						withTicks(await ctx.get(Talk, { workspace, artifact: deck }), "edit")?.drop({ on: [slide] }, ctx) ??
						null
					);
				},
				start: async (args, ctx) => live.start(args, ctx),
				leaveCard: async (_args, ctx) => store.leaveCard(of, ctx),
				hear: async (args, ctx) => {
					mustBeAgent(caller);

					return store.hear({ ...of, ...args }, ctx);
				},
			};
		},
	});
});

interface On {
	readonly workspace: WorkspaceId;
	readonly deck: DeckId;
}

/** Who may move the others through the deck: the first whose page presents it, for as long as that page is open. */
function presenterOn(
	host: FacetHost<PiRoamPrincipal>,
	self: Pick<Self<PiRoamPrincipal>, "derive">,
	on: On,
): Watchable<Author | null> {
	return self.derive([host.references(Presenter)], ([held]) => {
		const first = held.find(({ params }) => params.deck === on.deck && params.workspace === on.workspace)?.principal;

		return first?.kind === "person" ? { key: callerKey(first), name: first.name, agent: false } : null;
	});
}

const mayPresent: Admit<typeof Presenter, PiRoamPrincipal> = ({ workspace, deck }, principal, self) => {
	if (principal.kind !== "person") {
		return constant(deny("only people present"));
	}

	const { answers } = self.get(Gives, { workspace, callerKey: callerKey(principal) });

	return self.derive([answers], ([given]) => {
		const ticks: readonly string[] = Object.hasOwn(given, deck) ? (given[deck]?.ticks ?? []) : [];

		return ticks.includes("join") ? allow({}) : deny("you may only watch this deck");
	});
};
