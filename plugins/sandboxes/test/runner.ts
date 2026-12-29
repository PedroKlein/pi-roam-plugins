// A runner as a computer has it: the file that Pi hands out, in a process of its own.
import { type ChildProcess, spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, writeFile } from "node:fs/promises";
import { createServer, connect as dial, type Socket } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { type IdOf, idOf, ThingsList, until as untilValue, withTicks } from "@earendil-works/pi-roam/v1";
import type { TestServer } from "@earendil-works/pi-roam/v1/testing";
import { type RunnerNow, Runners } from "../contract.ts";
import { as, must, until, type World } from "./world.ts";

export interface Runner {
	readonly said: () => string;
	readonly stop: () => Promise<void>;
	/** Starts it again as it was, without its code. */
	readonly again: () => void;
}

/** The network between a runner and Pi, which can break. It follows Pi to the port of a new start. */
export interface Net {
	readonly address: string;
	readonly setCut: (isCut: boolean) => void;
	readonly close: () => void;
}

export async function netTo(server: () => TestServer): Promise<Net> {
	const open = new Set<Socket>();
	let isCut = false;

	const listener = createServer((near) => {
		if (isCut) {
			near.destroy();

			return;
		}

		const far = dial(server().port, "127.0.0.1");

		// Roam answers only under its own address; one request each, so that no second one comes unchanged.
		near.once("data", (head: Buffer) => {
			const own = head
				.toString("latin1")
				.replace(/^host: .*$/imu, `Host: 127.0.0.1:${String(server().port)}`)
				.replace(/^connection: keep-alive$/imu, "Connection: close");

			far.write(own, "latin1");
			near.pipe(far);
		});

		far.pipe(near);

		for (const [from, to] of [
			[near, far],
			[far, near],
		] as const) {
			open.add(from);
			from.on("error", () => undefined);

			from.on("close", () => {
				open.delete(from);
				to.end();
			});
		}
	});

	listener.listen(0, "127.0.0.1");
	await once(listener, "listening");
	const { port } = listener.address() as { readonly port: number };

	const cut = (): void => {
		for (const socket of open) {
			socket.destroy();
		}
	};

	return {
		address: `http://127.0.0.1:${String(port)}`,
		setCut: (next) => {
			isCut = next;

			if (next) {
				cut();
			}
		},
		close: () => {
			cut();
			listener.close();
		},
	};
}

export async function startRunner(address: string, name: string, code: string): Promise<Runner> {
	const folder = await mkdtemp(join(tmpdir(), "runner-"));
	const file = join(folder, "runner.mjs");
	const handed = await fetch(`${address}/x/pedroklein.sandboxes/runner.mjs`);
	await writeFile(file, await handed.text());
	let said = "";
	let child: ChildProcess;

	const run = (...more: readonly string[]): void => {
		child = spawn(process.execPath, [file, address, "--name", name, "--state", folder, ...more], {
			stdio: ["ignore", "pipe", "pipe"],
		});

		for (const output of [child.stdout, child.stderr]) {
			output?.on("data", (text: Buffer) => {
				said += text.toString();
			});
		}
	};

	run("--code", code);

	return {
		said: () => said,
		stop: async () => {
			if (child.exitCode === null && child.signalCode === null) {
				const ended = once(child, "exit");
				child.kill();
				await ended;
			}
		},
		again: () => {
			run();
		},
	};
}

type Managed = NonNullable<ReturnType<typeof managing>>;
const managing = (runners: Awaited<ReturnType<typeof runnersOf>>) => withTicks(runners, "manage");

/** The one that came with the plugin. */
export const runnersThing = async (w: World): Promise<IdOf<typeof Runners>> =>
	as(w, async (ctx) => {
		const { list } = await ctx.get(ThingsList, { workspace: w.pi, kind: Runners.name, from: "" });
		const [row] = (await untilValue(list, ({ rows }) => rows.length > 0, ctx)).rows;

		return must(row && idOf(Runners, row));
	});

const runnersOf = async (w: World, ctx: Parameters<Parameters<typeof as>[1]>[0]) =>
	ctx.get(Runners.contract, { workspace: w.pi, thing: await runnersThing(w) });

/** What the owner does on the Runners page. */
export const withRunners = async <T>(
	w: World,
	work: (runners: Managed, ctx: Parameters<Parameters<typeof as>[1]>[0]) => Promise<T>,
): Promise<T> => as(w, async (ctx) => work(must(managing(await runnersOf(w, ctx))), ctx));

export const invited = async (w: World): Promise<string> =>
	withRunners(w, async (runners, ctx) => (await runners.invite({}, ctx)).code);

/** Once `isSo` holds for the runner. */
export const seesRunner = async (w: World, name: string, isSo: (runner: RunnerNow) => boolean): Promise<RunnerNow> =>
	withRunners(w, async ({ runners }, ctx) => {
		const all = await untilValue(runners, (now) => now.some((one) => one.name === name && isSo(one)), ctx);

		return must(all.find((one) => one.name === name));
	});

export const says = async (runner: Runner, text: string): Promise<void> => until(() => runner.said().includes(text));
