// A session's wake-up on the server: a message the session gets when it is time, or at once when a person says so.
import { type FacetHost, forbidden, invalid, type PiRoamPrincipal, sessionOf } from "@earendil-works/pi-roam/v1";
import { ServerRuntime, Things, thingServer } from "@earendil-works/pi-roam/v1/server";
import { SessionControl } from "@earendil-works/pi-roam/v1/sessions";
import { WAKE_DAYS, Wake, WakeUp } from "../contract.ts";
import { routinesPlugin } from "../plugin.ts";
import { Clock } from "./clock.ts";
import type { ServerCtx } from "./people.ts";

const MINUTE = 60_000;
const LONGEST_MS = WAKE_DAYS * 24 * 60 * MINUTE;

const WakeValue = routinesPlugin.thingValue(WakeUp, "wake", {
	version: 1,
	schema: Wake,
	empty: { at: 0, text: "-", every: 0, until: 0 },
});

/** Serves every wake-up. */
export function serveWakeUps(host: FacetHost<PiRoamPrincipal>): void {
	thingServer(host, WakeUp, {
		values: [WakeValue],
		making: async ({ thing, workspace, input }, ctx) => {
			const latest = Date.now() + LONGEST_MS;

			if (input.at > latest || input.until > latest) {
				throw invalid("args", `A session is woken within ${String(WAKE_DAYS)} days. Draft a routine for later.`);
			}

			await WakeValue.start(thing, input, ctx);
			await (await ctx.get(Clock, {})).set({ thing, workspace, kind: "wake", at: input.at }, ctx);
		},
		implement: ({ thing, workspace, caller, self }) => {
			const wake = WakeValue.at(self, thing);
			const clock = self.get(Clock, {});
			const runtime = self.registry(ServerRuntime);

			const asServer = async <T>(work: (ctx: ServerCtx) => Promise<T>, ctx: ServerCtx): Promise<T> =>
				runtime.value.host.root(work, ctx);

			const setAt = async (at: number, ctx: ServerCtx): Promise<null> => {
				await wake.update((now) => ({ ...now, at }), ctx);

				return clock.set({ thing, workspace, kind: "wake", at }, ctx);
			};

			const remove = async (ctx: ServerCtx): Promise<null> => (await ctx.get(Things, {})).remove({ thing }, ctx);

			return {
				wake: () => wake.value,
				now: async (_args, ctx) => setAt(Date.now(), ctx),
				later: async ({ minutes }, ctx) =>
					setAt(Math.min(wake.value.value.at + minutes * MINUTE, Date.now() + LONGEST_MS), ctx),
				end: async (_args, ctx) => {
					await clock.drop({ thing }, ctx);

					return asServer(remove, ctx);
				},
				step: async (_args, given) => {
					if (caller.kind !== "server") {
						throw forbidden("Only the plugin's own clock does this.");
					}

					const { at, text, every, until } = wake.value.value;
					const now = Date.now();

					if (at > now) {
						return at;
					}

					return asServer(async (ctx) => {
						const control = await ctx.get(SessionControl, { session: sessionOf(workspace) });
						const author = { kind: "plugin", plugin: routinesPlugin.name, name: "Wake-up" } as const;
						await control.send({ text, author, requestId: `${thing}:${String(at)}` }, ctx);
						const next = now + every * MINUTE;

						if (every > 0 && next <= until) {
							await wake.update((each) => ({ ...each, at: next }), ctx);

							return next;
						}

						await remove(ctx);

						return 0;
					}, given);
				},
			};
		},
	});
}
