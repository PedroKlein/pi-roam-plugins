// What each bench does now, and the processes that do it.
import { existsSync, readFileSync, realpathSync } from "node:fs";
import { dirname, join } from "node:path";
import { type EpochMs, epochNow, invalid } from "@earendil-works/pi-roam/v1";
import type { Act, BenchId, Live, Run, Runs, What } from "../contract.ts";
import { Bench } from "./process.ts";
import type { Screen } from "./results.ts";

const PACKAGE = "@earendil-works/pi-roam";
const TEXT_MAX = 4000;

interface Picture {
	readonly shot: { readonly id: string };
	readonly image: string;
}

interface Ended {
	readonly result: unknown;
	readonly pictures: readonly Picture[];
}

interface Kept {
	readonly at: EpochMs;
	readonly runs: Runs;
	readonly pictures: { readonly id: string; readonly image: string }[];
}

interface At {
	last: Promise<unknown>;
	live: Live;
	/** The one whose test Pi is open. */
	open: Bench | undefined;
	running: Bench | undefined;
}

export interface RunOptions {
	readonly bench: BenchId;
	readonly folder: string;
	readonly run: Run;
	/** This plugin's own folder. */
	readonly plugin: string;
	readonly cache: string;
	/** Where this Pi runs the plugin under test from, if it does. */
	readonly installed: string | undefined;
	readonly models: readonly string[];
	readonly asks: Run["asks"];
	readonly onAsk: (model: string, request: unknown) => Promise<unknown>;
}

const IDLE: Live = { open: false };

export class Runner {
	readonly #benches = new Map<BenchId, At>();
	readonly #watching = new Set<(bench: BenchId) => void>();

	live(bench: BenchId): Live {
		return this.#benches.get(bench)?.live ?? IDLE;
	}

	watch(changed: (bench: BenchId) => void): () => void {
		this.#watching.add(changed);

		return () => {
			this.#watching.delete(changed);
		};
	}

	/** Runs it after the runs before it, and answers what it found, with its pictures. */
	async run(options: RunOptions): Promise<Kept> {
		const at = this.#at(options.bench);
		const kept = at.last.then(async () => this.#run(options));
		at.last = kept.catch(() => undefined);

		return kept;
	}

	async #run(options: RunOptions): Promise<Kept> {
		const { bench, folder, run, plugin } = options;
		const { what } = run;
		const at = this.#at(bench);
		const since = epochNow();
		const roam = roamFolder(folder);

		if (what === "try") {
			at.open?.stop();
		}

		const child = new Bench({
			plugin,
			roam,
			onStep: (step) => {
				this.#set(bench, { doing: { what, step, since } });
			},
			onAsk: options.onAsk,
			onEnd: () => {
				if (at.open === child) {
					at.open = undefined;
					this.#set(bench, { open: false });
				}
			},
		});

		at.running = child;
		this.#set(bench, { doing: { what, step: "", since }, failed: undefined });

		try {
			const { result, pictures } = endedOf(what, await child.ask(requestOf(options, roam)));

			if (what === "try") {
				at.open = child;
				this.#set(bench, { open: true });
			} else {
				child.stop();
			}

			const now = epochNow();

			return {
				at: now,
				runs: { [what]: { at: now, result } },
				pictures: pictures.map(({ shot, image }) => ({ id: shot.id, image })),
			};
		} catch (error) {
			child.stop();
			const text = (error instanceof Error ? error.message : String(error)).slice(0, TEXT_MAX);
			this.#set(bench, { failed: { what, text } });
			throw invalid("args", text);
		} finally {
			at.running = undefined;
			this.#set(bench, { doing: undefined });
		}
	}

	async link(bench: BenchId): Promise<{ readonly url: string }> {
		return this.#open(bench).ask({ command: "link" });
	}

	async screen(bench: BenchId, act: Act | undefined): Promise<Screen> {
		return this.#open(bench).ask({ command: "screen", ...(act === undefined ? {} : { act }) });
	}

	/** Ends the run there is, else the test Pi. */
	stop(bench: BenchId): void {
		const at = this.#at(bench);

		if (at.running === undefined) {
			at.open?.stop();
		} else {
			at.running.kill();
		}
	}

	end(): void {
		for (const { open, running } of this.#benches.values()) {
			open?.stop();
			running?.kill();
		}
	}

	#open(bench: BenchId): Bench {
		const { open } = this.#at(bench);

		if (open === undefined) {
			throw invalid("args", "No test Pi is open. Try the plugin first.");
		}

		return open;
	}

	#at(bench: BenchId): At {
		const at = this.#benches.get(bench) ?? {
			live: IDLE,
			open: undefined,
			running: undefined,
			last: Promise.resolve(),
		};

		this.#benches.set(bench, at);

		return at;
	}

	#set(bench: BenchId, change: { [K in keyof Live]?: Live[K] | undefined }): void {
		const at = this.#at(bench);

		const live = Object.fromEntries(
			Object.entries<unknown>({ ...at.live, ...change }).filter(([, value]) => value !== undefined),
		);

		at.live = live as Live;

		for (const changed of this.#watching) {
			changed(bench);
		}
	}
}

function requestOf({ folder, run, installed, cache, models, asks }: RunOptions, roam: string): object {
	const before = {
		folder,
		...(installed === undefined ? {} : { installed }),
		...(run.from === undefined ? {} : { ref: run.from }),
	};

	switch (run.what) {
		case "try":
			return { command: "try", folder };
		case "update":
			return { command: "update", ...before };
		case "ship":
			return { command: "ship", ...before, roam };
		case "agents":
			return { command: "agents", folder, asks, models };
		case "roam": {
			const now = { version: versionOf(roam), roam };

			return { command: "roam", folder, now, cache, ...(run.version === undefined ? {} : { version: run.version }) };
		}
	}
}

/** A run with pictures answers them beside its result, as they are kept apart. */
const endedOf = (what: What, ended: unknown): Ended =>
	what === "try" || what === "ship" ? (ended as Ended) : { result: ended, pictures: [] };

/** The folder whose `node_modules` hold the Pi Roam that runs, or the one the plugin's own repo has. */
function roamFolder(folder: string): string {
	const roam = [process.argv[1], join(folder, "plugin.json")]
		.filter((file) => file !== undefined && existsSync(file))
		.map((file) => modulesAbove(realpathSync(file ?? "")))
		.find((found) => found !== undefined);

	if (roam === undefined) {
		throw invalid("args", "I can't find the Pi Roam that runs here.");
	}

	return roam;
}

function modulesAbove(file: string): string | undefined {
	const at = dirname(file);

	if (existsSync(join(at, "node_modules", PACKAGE))) {
		return at;
	}

	return at === file ? undefined : modulesAbove(at);
}

function versionOf(roam: string): string {
	const file = join(roam, "node_modules", PACKAGE, "package.json");

	return (JSON.parse(readFileSync(file, "utf8")) as { readonly version: string }).version;
}
