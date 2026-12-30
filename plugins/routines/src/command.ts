// The command of a routine, in place of an agent.
import { arr, type FacetHost, forbidden, type PiRoamPrincipal, str } from "@earendil-works/pi-roam/v1";
import { ServerRuntime, thingServer } from "@earendil-works/pi-roam/v1/server";
import { MachineConnections } from "@earendil-works/pi-roam/v1/server/environments";
import { CommandLine, type Followed, Printed } from "../contract.ts";
import { routinesPlugin } from "../plugin.ts";
import { blockOf } from "./block.ts";
import { CUT_OFF, commandRuns } from "./command-run.ts";

/** More than can run at the same time. */
const KEPT = 12;

const NOTHING: Printed = { run: "", state: "none", note: "", text: "" };

const CommandValue = routinesPlugin.thingValue(CommandLine, "line", { version: 1, schema: str(), empty: "" });

/** Of its last runs, the newest first. */
const PrintedValue = routinesPlugin.thingValue(CommandLine, "printed", {
	version: 2,
	schema: arr(Printed),
	empty: [],
	migrate: (old) => [old as unknown as Printed],
});

/** Serves every routine's command. */
export function serveCommands(host: FacetHost<PiRoamPrincipal>): void {
	const running = commandRuns(host, "commands");

	thingServer(host, CommandLine, {
		values: [CommandValue, PrintedValue],
		making: async ({ thing, input }, ctx) => {
			await CommandValue.start(thing, input.command, ctx);
		},
		implement: ({ thing, workspace, caller, self }) => {
			const command = CommandValue.at(self, thing);
			const printed = PrintedValue.at(self, thing);
			const runtime = self.registry(ServerRuntime);
			const machines = self.registry(MachineConnections);

			const onlyServer = (): void => {
				if (caller.kind !== "server") {
					throw forbidden("Only the routine's own clock does this.");
				}
			};

			return {
				label: () => command.value,
				command: () => command.value,
				printed: () => self.derive([printed.value], ([all]) => all[0] ?? NOTHING),
				setCommand: async (next, ctx) => command.update(() => next.command, ctx),
				begin: async ({ run, text, person, values, at }, ctx) => {
					onlyServer();

					// A command isn't run twice for one run: nobody knows how far the first got.
					if (printed.value.value.some((each) => each.run === run)) {
						return { session: null };
					}

					await printed.update(
						(all) => [{ ...NOTHING, run, state: "running" as const }, ...all].slice(0, KEPT),
						ctx,
					);

					const order = { command: command.value.value, workspace, person, at, values, text };
					await running.start(run, order, runtime.value, machines.value);

					return { session: null };
				},
				follow: async ({ run }, ctx) => {
					onlyServer();
					const stands = running.stands(run);

					if (stands === "running") {
						return { state: "running", note: "", cost: 0 };
					}

					if (stands !== undefined) {
						const { note, text } = stands;

						const ended =
							stands.state === "done"
								? ({ run, state: "done", note, text } as const)
								: ({ run, state: "failed", note, text: "" } as const);

						await printed.update((all) => all.map((each) => (each.run === run ? ended : each)), ctx);
						running.forget(run);

						return followed(ended);
					}

					const now = printed.value.value.find((each) => each.run === run);

					return now === undefined || now.state === "running"
						? { state: "failed", note: CUT_OFF, cost: 0 }
						: followed(now);
				},
				halt: async ({ run }) => {
					onlyServer();
					running.cancel(run);

					return Promise.resolve(null);
				},
			};
		},
	});
}

const followed = ({ state, note, text }: Printed): Followed => ({
	state: state === "none" ? "running" : state,
	note,
	...(text === note ? {} : { report: blockOf(text) }),
	cost: 0,
});
