// What is live on a mockup and never stored: what moves on its canvas, and which screens Pi is about to change.
import {
	type Admit,
	allow,
	arr,
	constant,
	deny,
	EpochMs,
	epochNow,
	epochPlus,
	event,
	type FacetHost,
	invalid,
	method,
	obj,
	type PiRoamPrincipal,
	type Self,
	type Static,
	type Watchable,
	WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { callerKey, Gives } from "@earendil-works/pi-roam/v1/server";
import { type Can, Handed, type Here, MockupId, MockupKind, Motion, ScreenId, ViewerRemote } from "../contract.ts";
import { mockupsPlugin } from "../plugin.ts";

const DRAWING_MS = 12_000;
const BUSY_MS = 5 * 60_000;
/** A page sends about 30 a second. */
const MOTION_PER_SECOND = 60;

const TICK = { look: "read", join: "join", all: "edit" } as const satisfies Record<Can, string>;

/** One mockup's motion and the screens being changed, for everyone who has it open in a place. */
export const MockupLive = mockupsPlugin.local("live", {
	version: 1,
	params: { workspace: WorkspaceId, mockup: MockupId },
	members: {
		motion: event(Motion),
		busy: arr(obj({ screen: ScreenId, until: EpochMs })),
		move: method(Motion),
		start: method(obj({ screens: arr(ScreenId) })),
		finish: method(obj({ screen: ScreenId })),
		/** Screens of Pi Roam's own parts that Pi wants to look at: only a page can draw those. */
		asked: arr(ScreenId),
		drawing: method(obj({ screen: ScreenId }), Handed),
		hand: method(obj({ screen: ScreenId, drawing: Handed })),
	},
});

/** Serves what is live, and who is here. */
export function serveLive(host: FacetHost<PiRoamPrincipal>): void {
	host.serve(MockupLive, (_params, self) => {
		const motion = self.events<Motion>();
		const busy = self.writable<{ screen: string; until: EpochMs }[]>([]);
		const mayMove = budget();
		const asked = self.writable<string[]>([]);
		const waiting = new Map<string, ((drawing: Static<typeof Handed>) => void)[]>();

		return {
			motion,
			busy: self.derive([busy], ([now]) => now),
			move: async (moved) => {
				if (mayMove(moved.key)) {
					motion.emit(moved);
				}

				return Promise.resolve(null);
			},
			start: async ({ screens }) => {
				const until = epochPlus(epochNow(), BUSY_MS);

				busy.set([
					...busy.value.filter(({ screen }) => !screens.includes(screen)),
					...screens.map((screen) => ({ screen, until })),
				]);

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

	host.serve(ViewerRemote, () => ({}), { admit: mayView });
}

/** Everyone who has `mockup` open, once for each tab. */
export function hereOn(
	host: FacetHost<PiRoamPrincipal>,
	self: Self<PiRoamPrincipal>,
	mockup: MockupId,
): Watchable<Here[]> {
	return self.derive([host.references(ViewerRemote)], ([held]) =>
		held.flatMap(({ params, principal }) =>
			params.mockup !== mockup || principal?.kind !== "person"
				? []
				: [
						{
							tab: params.tab,
							by: { key: callerKey(principal), name: principal.name, agent: false },
							can: params.can,
						},
					],
		),
	);
}

/** Lets someone in who may do what their page says they can. */
const mayView: Admit<typeof ViewerRemote, PiRoamPrincipal> = ({ workspace, mockup, can }, principal, self) => {
	if (principal.kind !== "person") {
		return constant(deny("only people look at a mockup's canvas"));
	}

	const { answers } = self.get(Gives, { workspace, callerKey: callerKey(principal) });

	return self.derive([answers], ([given]) => {
		const answer = Object.hasOwn(given, mockup) ? given[mockup] : undefined;

		return answer?.kind === MockupKind.name && answer.ticks.includes(TICK[can])
			? allow({})
			: deny("no access to this mockup");
	});
};

function budget(): (key: string) => boolean {
	const sent = new Map<string, number>();
	let second = 0;

	return (key) => {
		const now = Math.floor(Date.now() / 1000);

		if (now !== second) {
			second = now;
			sent.clear();
		}

		const count = (sent.get(key) ?? 0) + 1;
		sent.set(key, count);

		return count <= MOTION_PER_SECOND;
	};
}
