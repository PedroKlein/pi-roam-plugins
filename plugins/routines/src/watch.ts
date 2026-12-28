// What a routine looks at outside of Roam: the clock has it look, it keeps what is new, and has the routine come for it.
import { createHash } from "node:crypto";
import {
	arr,
	type FacetHost,
	forbidden,
	int,
	obj,
	type PiRoamPrincipal,
	type Static,
	str,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import { ServerRuntime, thingServer } from "@earendil-works/pi-roam/v1/server";
import { MachineConnections, type MachineKeep } from "@earendil-works/pi-roam/v1/server/environments";
import { Rules, TEXT_MAX, Watch, Watched } from "../contract.ts";
import { routinesPlugin } from "../plugin.ts";
import { filled, valuesOf } from "./blanks.ts";
import { Clock } from "./clock.ts";
import { askGitHub, itemsOf, LIMIT } from "./github.ts";
import { endedWith, ranBy } from "./machine.ts";
import { thingOf } from "./parts.ts";
import type { ServerCtx } from "./people.ts";
import { watchWords } from "./watch-words.ts";
import { type Item, linesOf, newIn } from "./watching.ts";

const MINUTE = 60_000;
const SECONDS = 60;

/** How often it sees whether its routine is on again. */
const OFF_MS = 5000;

const KEPT = 40;

/** The routine asks for what happened since it asked last: this much more, as the two run beside each other. */
const OVERLAP_MS = 2000;

const WatchedValue = routinesPlugin.thingValue(Watch, "watched", {
	version: 1,
	schema: Watched,
	empty: { kind: "lines", command: "true", minutes: 5 },
});

const Seen = obj({
	/** When it looked first since the routine is on; 0 before. */
	since: int(),
	known: arr(obj({ key: str(), gone: int() })),
	happened: arr(obj({ at: int(), key: str(), title: str(), text: str() })),
	/** Why it couldn't look. */
	problem: str(),
});

type Seen = Static<typeof Seen>;

const NEVER: Seen = { since: 0, known: [], happened: [], problem: "" };

const SeenValue = routinesPlugin.thingValue(Watch, "watch-seen", { version: 1, schema: Seen, empty: NEVER });

/** Serves everything routines look at. */
export function serveWatches(host: FacetHost<PiRoamPrincipal>): void {
	thingServer(host, Watch, {
		values: [WatchedValue, SeenValue],
		making: async ({ thing, workspace, input }, ctx) => {
			await WatchedValue.start(thing, input, ctx);
			await (await ctx.get(Clock, {})).set({ thing, workspace, kind: "watch", at: Date.now() }, ctx);
		},
		implement: ({ thing, workspace, caller, self }) => {
			const watched = WatchedValue.at(self, thing);
			const seen = SeenValue.at(self, thing);
			const clock = self.get(Clock, {});
			const runtime = self.registry(ServerRuntime);
			const machines = self.registry(MachineConnections);

			const look = async (rules: ThingRules, ctx: ServerCtx): Promise<void> => {
				const { since, known, happened } = seen.value.value;
				const { items, full } = await itemsNow(watched.value.value, { workspace, ...rules }, machines.value, ctx);
				const next = newIn(items, known, { since, full });
				const at = Date.now();

				const fresh = next.fresh.toReversed().map(({ key, title, text }) => ({
					at,
					key: createHash("sha256")
						.update(`${key} ${String(at)}`)
						.digest("hex"),
					title: title.slice(0, 200),
					text: text.slice(0, TEXT_MAX),
				}));

				await seen.update(
					() => ({
						since: since === 0 ? at : since,
						known: next.known,
						happened: since === 0 ? [] : [...fresh, ...happened].slice(0, KEPT),
						problem: "",
					}),
					ctx,
				);
			};

			return {
				label: () =>
					self.derive([watched.value, seen.value], ([what, { problem }]) =>
						problem === "" ? watchWords(what) : `${watchWords(what)}. Can't look now: ${problem}`,
					),
				watched: () => watched.value,
				setWatched: async (next, ctx) => {
					await seen.update(() => NEVER, ctx);
					await watched.update(() => next, ctx);

					return clock.set({ thing, workspace, kind: "watch", at: Date.now() }, ctx);
				},
				look: async ({ since, now }) =>
					Promise.resolve({
						starts: seen.value.value.happened
							.filter(({ at }) => at > since - OVERLAP_MS && at <= now)
							.slice(0, 20)
							.map(({ key, title, text }) => ({ key, title, text })),
						again: 0,
					}),
				step: async (_args, given) => {
					if (caller.kind !== "server") {
						throw forbidden("Only the plugin's own clock does this.");
					}

					return runtime.value.host.root(async (ctx) => {
						const id = await thingOf(Rules, workspace, ctx);
						const held = id === undefined ? undefined : await ctx.get(Rules.contract, { workspace, thing: id });
						const rules = held === undefined ? undefined : withTicks(held, "read");

						if (id === undefined || rules?.status.value.on !== true) {
							if (seen.value.value.since > 0) {
								await seen.update((now) => ({ ...NEVER, happened: now.happened }), ctx);
							}

							return Date.now() + OFF_MS;
						}

						const before = seen.value.value;

						try {
							const { blanks, at: where } = rules.setup.value;
							const { person } = rules.status.value.as;
							await look({ person, at: where, values: valuesOf(blanks, []) }, ctx);
						} catch (error) {
							const problem = error instanceof Error ? error.message : String(error);
							await seen.update((now) => ({ ...now, problem: problem.slice(0, 300) }), ctx);
						}

						if (seen.value.value.happened !== before.happened || seen.value.value.problem !== before.problem) {
							await clock.set({ thing: id, workspace, kind: "routine", at: Date.now() }, ctx);
						}

						const what = watched.value.value;

						return Date.now() + (what.kind === "lines" ? what.minutes : 1) * MINUTE;
					}, given);
				},
			};
		},
	});
}

type ThingRules = Pick<Parameters<typeof ranBy>[0], "person" | "values" | "at">;

/** What is there now, and whether there is more. */
async function itemsNow(
	watched: Watched,
	where: Pick<Parameters<typeof ranBy>[0], "person" | "values" | "at" | "workspace">,
	keep: MachineKeep,
	ctx: ServerCtx,
): Promise<{ readonly items: Item[]; readonly full: boolean }> {
	const ask =
		watched.kind === "lines"
			? { command: watched.command, values: where.values }
			: { ...askGitHub({ ...watched, repo: filled(watched.repo, where.values).trim() }), outside: true };

	const said = await ranBy({ ...where, ...ask, seconds: SECONDS }, keep, ctx);

	// Tools that look for something end with 1 when there is nothing.
	if (said.exitCode > 1 || (said.exitCode === 1 && (said.problem !== "" || watched.kind === "github"))) {
		throw new Error(endedWith(said));
	}

	const items = watched.kind === "lines" ? linesOf(said.stdout) : itemsOf(watched.is, said.stdout);

	return { items, full: watched.kind === "github" && items.length >= LIMIT };
}
