// What is live on a deck and never stored: which slides Pi is about to change, and which one its presenter shows.
import {
	arr,
	EpochMs,
	epochNow,
	epochPlus,
	type FacetHost,
	method,
	nul,
	obj,
	type PiRoamPrincipal,
	union,
	WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { DeckId, SlideId } from "../contract.ts";
import { presentationsPlugin } from "../plugin.ts";

const BUSY_MS = 5 * 60_000;

/** One deck, for everyone who has it open in a place. */
export const DeckLive = presentationsPlugin.local("live", {
	version: 1,
	params: { workspace: WorkspaceId, deck: DeckId },
	members: {
		busy: arr(obj({ slide: SlideId, until: EpochMs })),
		start: method(obj({ slides: arr(SlideId) })),
		finish: method(obj({ slide: SlideId })),
		/** None while nobody presents. */
		shown: union([SlideId, nul()]),
		go: method(obj({ slide: union([SlideId, nul()]) })),
	},
});

export function serveLive(host: FacetHost<PiRoamPrincipal>): void {
	host.serve(DeckLive, (_params, self) => {
		const busy = self.writable<{ slide: string; until: EpochMs }[]>([]);
		const shown = self.writable<string | null>(null);

		return {
			busy: self.derive([busy], ([now]) => now),
			shown: self.derive([shown], ([now]) => now),
			start: async ({ slides }) => {
				const until = epochPlus(epochNow(), BUSY_MS);
				const started = slides.map((slide) => ({ slide, until }));
				busy.set([...busy.value.filter(({ slide }) => !slides.includes(slide)), ...started]);

				// Pi may stop, or change its mind, before it draws them.
				setTimeout(() => {
					busy.set(busy.value.filter((each) => !started.includes(each)));
				}, BUSY_MS).unref();

				return Promise.resolve(null);
			},
			finish: async ({ slide: done }) => {
				if (busy.value.some(({ slide }) => slide === done)) {
					busy.set(busy.value.filter(({ slide }) => slide !== done));
				}

				return Promise.resolve(null);
			},
			go: async ({ slide }) => {
				shown.set(slide);

				return Promise.resolve(null);
			},
		};
	});
}
