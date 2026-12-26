// Who drives each session's browser by hand, on the server: one per session at most, told to each watcher, and
// waited for by the agents' calls. Kept in memory: a reload or restart lets go of every browser.
/** A person driving a session's browser. */
export interface Driving {
	readonly person: string;
	readonly name: string;
}

type Listener = (driver: Driving | null) => void;

const driving = new Map<string, Driving>();
const listeners = new Map<string, Set<Listener>>();

/** Who drives session `session`'s browser now. */
export function driverOf(session: string): Driving | null {
	return driving.get(session) ?? null;
}

/** Sets who drives session `session`'s browser (`null`: no one), telling its watchers. */
export function setDriver(session: string, driver: Driving | null): void {
	if (driver === null) {
		driving.delete(session);
	} else {
		driving.set(session, driver);
	}

	for (const listener of listeners.get(session) ?? []) {
		listener(driver);
	}
}

/** Calls `listener` at each change of session `session`'s driver; answers the stop. */
export function watchDriver(session: string, listener: Listener): () => void {
	const set = listeners.get(session) ?? new Set();
	set.add(listener);
	listeners.set(session, set);

	return () => {
		set.delete(listener);

		if (set.size === 0) {
			listeners.delete(session);
		}
	};
}

/** Resolves once no one drives session `session`'s browser; rejects when `signal` aborts first. */
export async function untilFree(session: string, signal: AbortSignal | undefined): Promise<void> {
	if (driverOf(session) === null) {
		return;
	}

	const { promise, resolve, reject } = Promise.withResolvers<undefined>();

	const stop = watchDriver(session, (driver) => {
		if (driver === null) {
			resolve(undefined);
		}
	});

	const aborted = () => {
		reject(signal?.reason);
	};

	signal?.addEventListener("abort", aborted, { once: true });

	try {
		await promise;
	} finally {
		stop();
		signal?.removeEventListener("abort", aborted);
	}
}
