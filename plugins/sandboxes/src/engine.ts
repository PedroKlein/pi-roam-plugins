// Where `docker` runs: on this device, or on the computer of a runner.
import type { Connection } from "@earendil-works/pi-roam/v1/server";
import { type RunOptions, run, shellEnv } from "./program.ts";

export interface Engine {
	/** The runner's name; empty for this device. */
	readonly runner: string;
	/** Runs `docker` with `args` and answers its trimmed output; rejects with what it said when it fails. */
	readonly run: (args: readonly string[], options?: RunOptions) => Promise<string>;
	/** How a connection starts the `pi-env` that `args` runs. They are asked for at each start. */
	readonly reaching: (args: () => Promise<readonly string[]>) => ConstructorParameters<typeof Connection>[0];
}

/** What `docker` of this device talks to. */
export const HERE: Engine = {
	runner: "",
	run: async (args, options) => run(["docker", ...args], options),
	reaching: (args) => ({ command: async () => commandHere(await args()) }),
};

export const commandHere = async (args: readonly string[]): Promise<readonly string[]> => [
	...(await shellEnv()),
	"docker",
	...args,
];
