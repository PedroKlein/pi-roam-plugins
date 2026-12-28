// The command of a routine, in place of an agent: it runs beside the clock's steps, which come and ask how it goes.
import {
	arr,
	type Context,
	contribute,
	type FacetHost,
	forbidden,
	type PiRoamPrincipal,
	str,
	withCancel,
} from "@earendil-works/pi-roam/v1";
import { ServerRuntime, thingServer } from "@earendil-works/pi-roam/v1/server";
import { MachineConnections } from "@earendil-works/pi-roam/v1/server/environments";
import { CommandLine, type Followed, Printed, REPORT_MAX } from "../contract.ts";
import { routinesPlugin } from "../plugin.ts";
import { endedWith, ranBy } from "./machine.ts";

const NOTE_MAX = 200;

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

interface Running {
	readonly cancel: () => void;
	/** Once it ended. */
	printed?: Printed;
}

/** Serves every routine's command. */
export function serveCommands(host: FacetHost<PiRoamPrincipal>): void {
	const live = Promise.withResolvers<Context>();
	const running = new Map<string, Running>();

	contribute(host, routinesPlugin.id("commands"), (self) => {
		self.onLive(async (context) => {
			live.resolve(context);

			return Promise.resolve();
		});
	});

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

					const { context, cancel } = withCancel(await live.promise);
					const mine: Running = { cancel };
					running.set(run, mine);
					const order = { command: command.value.value, workspace, person, at, values, text };

					void runtime.value.host
						.root(async (root) => ranBy(order, machines.value, root), context)
						.then((said) => (said.exitCode === 0 ? wentWell(run, said.stdout) : failed(run, endedWith(said))))
						.catch((error: unknown) => failed(run, error instanceof Error ? error.message : String(error)))
						.then((ended) => {
							mine.printed = ended;
						});

					return { session: null };
				},
				follow: async ({ run }, ctx) => {
					onlyServer();
					const ended = running.get(run)?.printed;

					if (ended !== undefined) {
						await printed.update((all) => all.map((each) => (each.run === run ? ended : each)), ctx);
						running.delete(run);
					}

					const now = ended ?? printed.value.value.find((each) => each.run === run);

					if (now !== undefined && now.state !== "running") {
						return followed(now);
					}

					return running.has(run)
						? { state: "running", note: "", cost: 0 }
						: { state: "failed", note: "Pi restarted or updated while it ran", cost: 0 };
				},
				halt: async ({ run }) => {
					onlyServer();
					running.get(run)?.cancel();
					running.delete(run);

					return Promise.resolve(null);
				},
			};
		},
	});
}

const failed = (run: string, note: string): Printed => ({ run, state: "failed", note, text: "" });

function wentWell(run: string, stdout: string): Printed {
	const last = stdout.split("\n").at(-1) ?? "";

	return {
		run,
		state: "done",
		note: last.length > NOTE_MAX ? `${last.slice(0, NOTE_MAX - 1)}…` : last,
		text: stdout.slice(-REPORT_MAX),
	};
}

const followed = ({ state, note, text }: Printed): Followed => ({
	state: state === "none" ? "running" : state,
	note,
	...(text === note ? {} : { report: text }),
	cost: 0,
});
