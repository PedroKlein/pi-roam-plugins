// The check of a routine: a command that decides whether a run is worth starting, before a model is asked anything.

import { createHash } from "node:crypto";
import { bool, type FacetHost, forbidden, obj, type PiRoamPrincipal, str } from "@earendil-works/pi-roam/v1";
import { ServerRuntime, thingServer } from "@earendil-works/pi-roam/v1/server";
import { MachineConnections } from "@earendil-works/pi-roam/v1/server/environments";
import { Check, Last, TEXT_MAX } from "../contract.ts";
import { routinesPlugin } from "../plugin.ts";
import { endedWith, ranBy } from "./machine.ts";
import type { ServerCtx } from "./people.ts";

const SECONDS = 60;

const CheckingValue = routinesPlugin.thingValue(Check, "checking", {
	version: 1,
	schema: obj({ command: str(), changed: bool() }),
	empty: { command: "", changed: false },
});

const NEVER: Last = { at: 0, said: "none", note: "" };

const LastValue = routinesPlugin.thingValue(Check, "last", {
	version: 1,
	schema: Last,
	empty: NEVER,
});

/** What the newest run it let start was told, and what the last one that went well was. */
const ToldValue = routinesPlugin.thingValue(Check, "told", {
	version: 1,
	schema: obj({ run: str(), told: str(), settled: str() }),
	empty: { run: "", told: "", settled: "" },
});

/** Serves every check. */
export function serveChecks(host: FacetHost<PiRoamPrincipal>): void {
	thingServer(host, Check, {
		values: [CheckingValue, LastValue, ToldValue],
		making: async ({ thing, input }, ctx) => {
			await CheckingValue.start(thing, input, ctx);
		},
		implement: ({ thing, workspace, caller, self }) => {
			const checking = CheckingValue.at(self, thing);
			const last = LastValue.at(self, thing);
			const told = ToldValue.at(self, thing);
			const runtime = self.registry(ServerRuntime);
			const machines = self.registry(MachineConnections);

			const onlyServer = (): void => {
				if (caller.kind !== "server") {
					throw forbidden("Only the routine's own clock does this.");
				}
			};

			const note = async (said: Last["said"], text: string, ctx: ServerCtx): Promise<void> => {
				await last.update(() => ({ at: Date.now(), said, note: text }), ctx);
			};

			return {
				label: () => self.derive([checking.value], ([{ command }]) => command),
				checking: () => checking.value,
				last: () => last.value,
				setChecking: async (next, ctx) => {
					if (next.command !== checking.value.value.command) {
						await told.update((now) => ({ ...now, settled: "" }), ctx);
					}

					return checking.update(() => next, ctx);
				},
				ask: async ({ run, person, values }, ctx) => {
					onlyServer();
					const { command, changed } = checking.value.value;
					let printed: string;

					try {
						const order = { command, workspace, person, values, seconds: SECONDS };
						const said = await runtime.value.host.root(async (root) => ranBy(order, machines.value, root), ctx);

						// Tools that look for something end with 1 when there is nothing.
						if (said.exitCode > 1 || (said.exitCode === 1 && said.problem !== "")) {
							throw new Error(endedWith(said));
						}

						printed = said.stdout;
					} catch (error) {
						await note("failed", error instanceof Error ? error.message : String(error), ctx);

						throw error;
					}

					const seen = createHash("sha256").update(printed).digest("hex");
					const go = printed !== "" && !(changed && seen === told.value.value.settled);

					if (go) {
						await told.update((now) => ({ ...now, run, told: seen }), ctx);
					}

					await note(go ? "go" : "nothing", "", ctx);

					return { go, text: printed.slice(0, TEXT_MAX) };
				},
				settled: async ({ run }, ctx) => {
					onlyServer();
					await told.update((now) => (now.run === run ? { ...now, settled: now.told } : now), ctx);

					return null;
				},
			};
		},
	});
}
