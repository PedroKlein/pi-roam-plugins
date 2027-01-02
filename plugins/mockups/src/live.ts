// What is live on a mockup and never stored: which screens Pi is about to change, and which it wants to look at.
import {
	arr,
	EpochMs,
	epochNow,
	epochPlus,
	type FacetHost,
	invalid,
	method,
	obj,
	type PiRoamPrincipal,
	type Static,
	WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { Handed, MockupId, ScreenId } from "../contract.ts";
import { mockupsPlugin } from "../plugin.ts";

const DRAWING_MS = 12_000;
const BUSY_MS = 5 * 60_000;
/** The screens of a mockup being changed, for everyone who has it open in a place. */
export const MockupLive = mockupsPlugin.local("live", {
	version: 1,
	params: { workspace: WorkspaceId, mockup: MockupId },
	members: {
		busy: arr(obj({ screen: ScreenId, until: EpochMs })),
		start: method(obj({ screens: arr(ScreenId) })),
		finish: method(obj({ screen: ScreenId })),
		/** Screens of Pi Roam's own parts that Pi wants to look at: only a page can draw those. */
		asked: arr(ScreenId),
		drawing: method(obj({ screen: ScreenId }), Handed),
		hand: method(obj({ screen: ScreenId, drawing: Handed })),
	},
});

export function serveLive(host: FacetHost<PiRoamPrincipal>): void {
	host.serve(MockupLive, (_params, self) => {
		const busy = self.writable<{ screen: string; until: EpochMs }[]>([]);
		const asked = self.writable<string[]>([]);
		const waiting = new Map<string, ((drawing: Static<typeof Handed>) => void)[]>();

		return {
			busy: self.derive([busy], ([now]) => now),
			start: async ({ screens }) => {
				const until = epochPlus(epochNow(), BUSY_MS);
				const started = screens.map((screen) => ({ screen, until }));
				busy.set([...busy.value.filter(({ screen }) => !screens.includes(screen)), ...started]);

				// Pi may stop, or change its mind, before it draws them.
				setTimeout(() => {
					busy.set(busy.value.filter((each) => !started.includes(each)));
				}, BUSY_MS).unref();

				return Promise.resolve(null);
			},
			asked: self.derive([asked], ([now]) => now),
			drawing: async ({ screen }) => {
				const { promise, resolve, reject } = Promise.withResolvers<Static<typeof Handed>>();
				waiting.set(screen, [...(waiting.get(screen) ?? []), resolve]);
				asked.set([...new Set([...asked.value, screen])]);

				const timer = setTimeout(() => {
					waiting.delete(screen);
					asked.set(asked.value.filter((each) => each !== screen));
					reject(invalid("args", "Only an open page can draw this screen, and nobody has the mockup open now."));
				}, DRAWING_MS);

				return promise.finally(() => {
					clearTimeout(timer);
				});
			},
			hand: async ({ screen, drawing }) => {
				asked.set(asked.value.filter((each) => each !== screen));

				for (const give of waiting.get(screen) ?? []) {
					give(drawing);
				}

				waiting.delete(screen);

				return Promise.resolve(null);
			},
			finish: async ({ screen: done }) => {
				if (busy.value.some(({ screen }) => screen === done)) {
					busy.set(busy.value.filter(({ screen }) => screen !== done));
				}

				return Promise.resolve(null);
			},
		};
	});
}
