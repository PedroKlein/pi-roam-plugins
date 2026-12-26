// Holding the Mac awake: `caffeinate` runs while something wants it, and a little longer, so that short gaps between
// runs don't let it sleep.
import { type ChildProcess, execFile, spawn } from "node:child_process";
import { promisify } from "node:util";
import type { Awake } from "../contract.ts";

const run = promisify(execFile);

const LINGER_MS = 60_000;

export interface AwakeWants {
	readonly working: number;
	readonly whileWorking: boolean;
	readonly until: number;
	readonly batteryFloor: number;
}

export class Keeper {
	#child: ChildProcess | undefined;
	#wantedAt = 0;
	#missing = false;

	/** Holds or lets go as `wants` say at `now`, and answers where that leaves the Mac. */
	async update(wants: AwakeWants, now: number): Promise<Awake> {
		const { working } = wants;

		if (wants.until > now || (wants.whileWorking && working > 0)) {
			this.#wantedAt = now;
		} else if (now - this.#wantedAt >= LINGER_MS || !wants.whileWorking) {
			this.release();

			return { state: "may-sleep", working };
		}

		if (await belowFloor(wants.batteryFloor)) {
			this.release();

			return { state: "low-battery", working };
		}

		this.#hold();

		return { state: this.#missing ? "unavailable" : "awake", working };
	}

	release(): void {
		this.#child?.kill();
		this.#child = undefined;
	}

	#hold(): void {
		if (this.#child !== undefined || this.#missing) {
			return;
		}

		// `-i` stops idle sleep only: the screen still turns off. `-w` ends it with this process, also after a crash.
		const child = spawn("caffeinate", ["-i", "-w", String(process.pid)], { stdio: "ignore" });
		this.#child = child;

		child.once("error", () => {
			this.#missing = true;
		});

		child.once("exit", () => {
			if (this.#child === child) {
				this.#child = undefined;
			}
		});
	}
}

async function belowFloor(floor: number): Promise<boolean> {
	if (floor === 0) {
		return false;
	}

	try {
		const { stdout } = await run("pmset", ["-g", "batt"]);
		const charge = /(\d+)%/.exec(stdout)?.[1];

		return stdout.includes("'Battery Power'") && charge !== undefined && Number(charge) <= floor;
	} catch {
		return false;
	}
}
