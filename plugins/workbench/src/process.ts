// The bench's processes on this device. One that tried a plugin stays, with its test Pi, until nobody looked for a
// while.
import { type ChildProcess, spawn } from "node:child_process";
import { join } from "node:path";
import { createInterface } from "node:readline";

const IDLE_MS = 15 * 60_000;
const NOISE_MAX = 2000;

export interface BenchOptions {
	/** This plugin's folder. */
	readonly plugin: string;
	/** The folder whose `node_modules` hold the Pi Roam to run on. */
	readonly roam: string;
	readonly onStep: (step: string) => void;
	readonly onAsk: (model: string, request: unknown) => Promise<unknown>;
	readonly onEnd: () => void;
}

interface Waiting {
	readonly done: (result: unknown) => void;
	readonly failed: (error: Error) => void;
}

type Line = Partial<{ step: string; result: unknown; error: string; ask: string; model: string; request: unknown }>;

export class Bench {
	readonly #child: ChildProcess;
	readonly #options: BenchOptions;
	/** Answers come in the order of the requests. */
	readonly #waiting: Waiting[] = [];
	#noise = "";
	#idle: ReturnType<typeof setTimeout> | undefined;

	constructor(options: BenchOptions) {
		this.#options = options;
		const folder = join(options.plugin, "bench");

		this.#child = spawn(
			process.execPath,
			["--disable-warning=ExperimentalWarning", "--import", join(folder, "resolve.ts"), join(folder, "main.ts")],
			{
				cwd: options.roam,
				env: { ...process.env, WORKBENCH_ROAM: options.roam, NODE_TEST_CONTEXT: undefined },
				stdio: ["pipe", "pipe", "pipe"],
			},
		);

		if (this.#child.stdout !== null) {
			createInterface({ input: this.#child.stdout }).on("line", (line) => {
				this.#read(line);
			});
		}

		this.#child.stderr?.on("data", (data: Buffer) => {
			this.#noise = (this.#noise + data.toString()).slice(-NOISE_MAX);
		});

		// What it still had to read when it ended is no news: `exit` tells it.
		this.#child.stdin?.on("error", () => undefined);

		this.#child.on("error", (error) => {
			this.#end(error.message);
		});

		this.#child.on("exit", () => {
			this.#end(this.#noise.trim() === "" ? "The bench ended" : this.#noise.trim());
		});
	}

	async ask<T>(request: object): Promise<T> {
		clearTimeout(this.#idle);

		const answered = new Promise<unknown>((done, failed) => {
			this.#waiting.push({ done, failed });
		});

		this.#write(request);

		try {
			return (await answered) as T;
		} finally {
			this.#idle = setTimeout(() => {
				this.stop();
			}, IDLE_MS);

			this.#idle.unref();
		}
	}

	stop(): void {
		clearTimeout(this.#idle);
		this.#child.stdin?.end();
		const { onEnd } = this.#options;

		// It closes its test Pi by itself; this is for one that hangs.
		const late = setTimeout(() => this.#child.kill("SIGKILL"), 10_000);
		late.unref();
		onEnd();
	}

	/** Ends it in the middle of its work. */
	kill(): void {
		this.#child.kill("SIGTERM");
	}

	#write(line: object): void {
		this.#child.stdin?.write(`${JSON.stringify(line)}\n`);
	}

	#read(line: string): void {
		let said: Line;

		try {
			said = JSON.parse(line) as Line;
		} catch {
			// A plugin under test may print what it likes.
			return;
		}

		if (said.step !== undefined) {
			this.#options.onStep(said.step);
		} else if (said.ask !== undefined) {
			void this.#answer(said.ask, said.model ?? "", said.request);
		} else if (said.error !== undefined) {
			this.#waiting.shift()?.failed(new Error(said.error));
		} else if ("result" in said) {
			this.#waiting.shift()?.done(said.result);
		}
	}

	async #answer(answered: string, model: string, request: unknown): Promise<void> {
		this.#write({ answered, said: await this.#options.onAsk(model, request) });
	}

	#end(why: string): void {
		for (const { failed } of this.#waiting.splice(0)) {
			failed(new Error(why));
		}

		this.#options.onEnd();
	}
}
