// What the server knows of each session's browser: who drives it by hand and the dialog its page waits on. Told to each
// watcher, and waited for by the agents' calls. Kept in memory: a reload or restart lets go of every browser.
import type { Static } from "@earendil-works/pi-roam/v1";
import type { PageDialog } from "../contract.ts";

/** A person driving a session's browser. */
export interface Driving {
	readonly person: string;
	readonly name: string;
}

/** A session's browser as the server knows it. */
export interface BrowserState {
	readonly driver: Driving | null;
	readonly dialog: Static<typeof PageDialog> | null;
}

type Listener = (state: BrowserState) => void;

const START: BrowserState = { driver: null, dialog: null };
const states = new Map<string, BrowserState>();
const listeners = new Map<string, Set<Listener>>();

/** Session `session`'s browser now. */
export function browserState(session: string): BrowserState {
	return states.get(session) ?? START;
}

/** Changes what is known of session `session`'s browser, telling its watchers. */
export function changeBrowser(session: string, change: Partial<BrowserState>): void {
	const next = { ...browserState(session), ...change };
	states.set(session, next);

	for (const listener of listeners.get(session) ?? []) {
		listener(next);
	}
}

/** Calls `listener` at each change of session `session`'s browser; answers the stop. */
export function watchBrowser(session: string, listener: Listener): () => void {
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
	if (browserState(session).driver === null) {
		return;
	}

	const { promise, resolve, reject } = Promise.withResolvers<undefined>();

	const stop = watchBrowser(session, ({ driver }) => {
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
