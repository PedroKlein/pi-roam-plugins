// The one clock of the plugin: which routines and wake-ups want attention when, kept over a restart, and the loop that
// gives it to them.
import {
	arr,
	type Ctx,
	contribute,
	type FacetHost,
	int,
	method,
	obj,
	type PiRoamPrincipal,
	query,
	reportError,
	type Static,
	str,
	type ThingId,
	type WorkspaceId,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import { ServerRuntime, Things } from "@earendil-works/pi-roam/v1/server";
import { RoamEvent, Rules, WakeUp, Watch } from "../contract.ts";
import { routinesPlugin } from "../plugin.ts";

const LOOK_MS = 1000;

/** How long a step may take before its row is due again: only a crash lets it get there. */
const LEASE_MS = 10 * 60_000;

const RETRY_MS = 60_000;

const Row = {
	thing: str<ThingId>(),
	workspace: str<WorkspaceId>(),
	/** "routine", "event" or "watch" for what starts one, or "wake" for a session's wake-up. */
	kind: str(),
};

const Due = obj({ ...Row, at: int() });

type Due = Static<typeof Due>;

const Rows = routinesPlugin.table("clock", {
	version: 1,
	columns: { ...Row, at: int() },
	key: ["thing"],
	indexes: { by_at: ["at", "thing"] },
});

/** When each thing wants attention. */
export const Clock = routinesPlugin.local("clock", {
	version: 1,
	params: {},
	members: {
		set: method(Due),
		drop: method(obj({ thing: Row.thing })),
		/** The rows due at `now`, but those of `busy`; each is due again when its lease runs out. */
		claim: method(obj({ now: int(), busy: arr(Row.thing) }), arr(Due)),
		/** The step of a claimed row ended: `next` counts unless something asked for attention meanwhile. */
		settle: method(obj({ thing: Row.thing, lease: int(), next: int() })),
		/** Makes everything that waits due, after a start. */
		wake: method(obj({ now: int() })),
	},
});

/** Serves the clock and runs it for as long as the plugin is installed. */
export function serveClock(host: FacetHost<PiRoamPrincipal>): void {
	host.serve(Clock, (_params, self) => {
		const rows = self.table(Rows);

		return {
			set: async (row, ctx) =>
				self.tx((tx) => {
					tx.put(rows, row);

					return null;
				}, ctx),
			drop: async (key, ctx) =>
				self.tx((tx) => {
					tx.delete(rows, key);

					return null;
				}, ctx),
			claim: async ({ now, busy }, ctx) =>
				self.tx(async (tx) => {
					const due: Due[] = [];

					for await (const row of tx.rows(rows, query(Rows))) {
						if (row.at > 0 && row.at <= now && !busy.includes(row.thing)) {
							const leased = { ...row, at: now + LEASE_MS };
							tx.put(rows, leased);
							due.push(leased);
						}
					}

					return due;
				}, ctx),
			settle: async ({ thing, lease, next }, ctx) =>
				self.tx(async (tx) => {
					const row = await tx.get(rows, { thing });

					if (row?.at === lease) {
						tx.put(rows, { ...row, at: next });
					}

					return null;
				}, ctx),
			wake: async ({ now }, ctx) =>
				self.tx(async (tx) => {
					for await (const row of tx.rows(rows, query(Rows))) {
						if (row.at > now) {
							tx.put(rows, { ...row, at: now });
						}
					}

					return null;
				}, ctx),
		};
	});

	contribute(host, routinesPlugin.id("ticking"), (self) => {
		const clock = self.get(Clock, {});
		const runtime = self.registry(ServerRuntime);

		self.onLive(async (live) => {
			const busy = new Set<ThingId>();

			const attend = async (row: Due): Promise<void> => {
				const next = await runtime.value.host.root(async (ctx) => stepped(row, ctx), live);

				await (next === undefined
					? clock.drop({ thing: row.thing }, live)
					: clock.settle({ thing: row.thing, lease: row.at, next }, live));
			};

			await clock.wake({ now: Date.now() }, live);

			while (live.abortSignal?.aborted !== true) {
				for (const row of await clock.claim({ now: Date.now(), busy: [...busy] }, live)) {
					busy.add(row.thing);

					void attend(row)
						.catch((error: unknown) => {
							if (live.abortSignal?.aborted !== true) {
								reportError(`routines: the ${row.kind} ${row.thing}`, error, live);
							}
						})
						.finally(() => {
							busy.delete(row.thing);
						});
				}

				await new Promise((done) => {
					setTimeout(done, LOOK_MS);
				});
			}
		});
	});
}

/** Lets the thing of `row` do what is due; when to come back, or nothing when it is gone. */
async function stepped({ thing, workspace, kind }: Due, ctx: Ctx<PiRoamPrincipal>): Promise<number | undefined> {
	const things = await ctx.get(Things, {});

	if ((await things.nameOf({ thing }, ctx)) === null) {
		return undefined;
	}

	const [place] = await things.archivedOf({ workspaces: [workspace] }, ctx);

	if (place?.archived !== false) {
		return Date.now() + RETRY_MS;
	}

	try {
		if (kind === "wake") {
			const wake = await ctx.get(WakeUp.contract, { workspace, thing });

			const again = await withTicks(wake, "serve")?.step({}, ctx);

			return again === 0 ? undefined : again;
		}

		if (kind === "event") {
			return await withTicks(await ctx.get(RoamEvent.contract, { workspace, thing }), "serve")?.step({}, ctx);
		}

		if (kind === "watch") {
			return await withTicks(await ctx.get(Watch.contract, { workspace, thing }), "serve")?.step({}, ctx);
		}

		const rules = await ctx.get(Rules.contract, { workspace, thing });

		return await withTicks(rules, "serve")?.step({}, ctx);
	} catch (error) {
		reportError(`routines: the ${kind} ${thing}`, error, ctx);

		return Date.now() + RETRY_MS;
	}
}
