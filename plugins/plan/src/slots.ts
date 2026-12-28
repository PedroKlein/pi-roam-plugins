// How many subagents of a session's scripts work at once: the rest wait here, in the order they came.

export const AT_ONCE = 4;

export class Slots {
	#taken = 0;
	readonly #waiting = new Set<() => void>();

	/** Resolves once there is room; `at` once for work that already had its place before a restart. */
	async take(at: "once" | "turn", signal: AbortSignal | undefined): Promise<void> {
		if (at === "turn" && this.#taken >= AT_ONCE) {
			await new Promise<void>((resolve, reject) => {
				const go = () => {
					signal?.removeEventListener("abort", stop);
					resolve();
				};

				const stop = () => {
					this.#waiting.delete(go);
					reject(new DOMException("Stopped while it waited its turn", "AbortError"));
				};

				signal?.throwIfAborted();
				signal?.addEventListener("abort", stop, { once: true });
				this.#waiting.add(go);
			});
		}

		this.#taken += 1;
	}

	leave(): void {
		this.#taken -= 1;
		const [next] = this.#waiting;

		if (next !== undefined && this.#taken < AT_ONCE) {
			this.#waiting.delete(next);
			next();
		}
	}
}
