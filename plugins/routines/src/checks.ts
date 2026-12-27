// The check of a routine: a command that decides whether a run is worth starting, before a model is asked anything.

import { createHash } from "node:crypto";
import {
	bool,
	type FacetHost,
	forbidden,
	obj,
	type PersonId,
	type PiRoamPrincipal,
	str,
	type WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { ThisDevice } from "@earendil-works/pi-roam/v1/environments";
import { OneThing, ServerRuntime, Things, thingServer } from "@earendil-works/pi-roam/v1/server";
import {
	MachineConnections,
	type MachineKeep,
	machineAnswer,
	machineAvailable,
	reachMachine,
} from "@earendil-works/pi-roam/v1/server/environments";
import { nearestDefaults } from "@earendil-works/pi-roam/v1/server/sessions";
import { Check, Last, TEXT_MAX } from "../contract.ts";
import { routinesPlugin } from "../plugin.ts";
import type { ServerCtx } from "./people.ts";

const SECONDS = 60;

/** Enough of the output to tell it from the last, whatever it prints. */
const KEPT = 1_000_000;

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
				ask: async ({ run, person }, ctx) => {
					onlyServer();
					const { command, changed } = checking.value.value;
					let printed: string;

					try {
						printed = await runtime.value.host.root(
							async (root) => printedBy(command, { workspace, person }, machines.value, root),
							ctx,
						);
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

/** What `command` prints as `person`, where a run's session would work; an error that it reports is thrown. */
async function printedBy(
	command: string,
	{ workspace, person }: { readonly workspace: WorkspaceId; readonly person: PersonId },
	keep: MachineKeep,
	ctx: ServerCtx,
): Promise<string> {
	const { location } = await nearestDefaults(workspace, ctx);
	const device = (await ctx.get(OneThing, { kind: ThisDevice.name })).thing.value;
	const folder = location?.kind === "folder" ? location.location : undefined;
	const machine = folder?.machine ?? (location?.kind === "scratch" ? location.machine : device);
	const things = await ctx.get(Things, {});
	const caller = { kind: "person", person } as const;

	if (!machineAvailable(caller, await machineAnswer(things, workspace, machine, caller, ctx))) {
		throw new Error("The person it runs as may not use the machine");
	}

	const host = await reachMachine(things, keep, workspace, machine, ctx);

	if (host === undefined) {
		throw new Error("The machine can't be reached");
	}

	const said = { stdout: "", stderr: "" };

	const ran = await host.env.exec(
		command,
		{
			cwd: folder?.folder ?? host.home,
			timeout: SECONDS,
			onOutput: (text, _context, { stream }) => {
				said[stream] = (said[stream] + text).slice(0, KEPT);
			},
		},
		ctx,
	);

	if (!ran.ok) {
		throw new Error(ran.error.code === "timeout" ? `It took over ${String(SECONDS)} seconds` : ran.error.message);
	}

	const { exitCode } = ran.value;
	const problem = said.stderr.trim().split("\n", 1)[0] ?? "";

	if (exitCode > 1 || (exitCode === 1 && problem !== "")) {
		throw new Error(problem === "" ? `It ended with code ${String(exitCode)}` : problem.slice(0, 200));
	}

	return said.stdout.trim();
}
