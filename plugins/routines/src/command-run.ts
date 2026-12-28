// Commands beside the clock's steps, which come and ask how each goes. Only this process knows them: a restart ends them.
import { type Context, contribute, type FacetHost, type PiRoamPrincipal, withCancel } from "@earendil-works/pi-roam/v1";
import type { ServerRuntime } from "@earendil-works/pi-roam/v1/server";
import type { MachineKeep } from "@earendil-works/pi-roam/v1/server/environments";
import { REPORT_MAX } from "../contract.ts";
import { routinesPlugin } from "../plugin.ts";
import { endedWith, type Order, ranBy } from "./machine.ts";

const NOTE_MAX = 200;

export const CUT_OFF = "Pi restarted or updated while it ran";

/** How a command ended: `refused` by its own error code, `failed` when it couldn't run. */
export interface CommandEnd {
	readonly state: "done" | "failed" | "refused";
	readonly note: string;
	/** The end of what it printed. */
	readonly text: string;
}

interface Running {
	readonly cancel: () => void;
	/** Once it ended. */
	end?: CommandEnd;
}

export interface CommandRuns {
	readonly start: (key: string, order: Order, runtime: ServerRuntime, machines: MachineKeep) => Promise<void>;
	/** How it goes; nothing for one that this process doesn't know. */
	readonly stands: (key: string) => CommandEnd | "running" | undefined;
	readonly forget: (key: string) => void;
	readonly cancel: (key: string) => void;
}

/** The commands of one kind of thing; `name` tells it from the others'. */
export function commandRuns(host: FacetHost<PiRoamPrincipal>, name: string): CommandRuns {
	const live = Promise.withResolvers<Context>();
	const running = new Map<string, Running>();

	contribute(host, routinesPlugin.id(name), (self) => {
		self.onLive(async (context) => {
			live.resolve(context);

			return Promise.resolve();
		});
	});

	return {
		start: async (key, order, runtime, machines) => {
			const { context, cancel } = withCancel(await live.promise);
			const mine: Running = { cancel };
			running.set(key, mine);

			void runtime.host
				.root(async (root) => ranBy(order, machines, root), context)
				.then((said): CommandEnd => {
					if (said.exitCode === 0) {
						return { state: "done", note: lastLine(said.stdout), text: said.stdout.slice(-REPORT_MAX) };
					}

					const text = [said.stdout, said.stderr].filter((each) => each !== "").join("\n");

					return { state: "refused", note: endedWith(said), text: text.slice(-REPORT_MAX) };
				})
				.catch(
					(error: unknown): CommandEnd => ({
						state: "failed",
						note: error instanceof Error ? error.message : String(error),
						text: "",
					}),
				)
				.then((end) => {
					mine.end = end;
				});
		},
		stands: (key) => {
			const mine = running.get(key);

			return mine === undefined ? undefined : (mine.end ?? "running");
		},
		forget: (key) => {
			running.delete(key);
		},
		cancel: (key) => {
			running.get(key)?.cancel();
			running.delete(key);
		},
	};
}

function lastLine(text: string): string {
	const last = text.split("\n").at(-1) ?? "";

	return last.length > NOTE_MAX ? `${last.slice(0, NOTE_MAX - 1)}…` : last;
}
