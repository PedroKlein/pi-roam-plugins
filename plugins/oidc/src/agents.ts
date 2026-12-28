import {
	BACKGROUND_CONTEXT,
	type Context,
	reportError,
	type SessionId,
	sleep,
	withAbortSignal,
} from "@earendil-works/pi-roam/v1";
import type { WorkerRunner } from "@earendil-works/pi-roam/v1/server";

const CHECK_MS = 60_000;

type Verdict = "kept off" | "trusted";

/** What the guard asks of the server. */
export interface AgentChecks {
	/** Whether agents are kept off This device at all. */
	readonly isOn: () => boolean;
	/** Checks who may write in the session. */
	readonly settle: (session: SessionId, context: Context) => Promise<Verdict>;
	/** The same, then answers once that changes, or after `ms`. */
	readonly check: (session: SessionId, ms: number, context: Context) => Promise<Verdict>;
}

/** Checks each session before its agents start, and again while they run, since a session can be shared at any time. */
export class AgentGuard {
	readonly #checks: AgentChecks;
	readonly #running = new Map<SessionId, AbortController>();

	constructor(checks: AgentChecks) {
		this.#checks = checks;
	}

	/** Checks what runs now again: someone's groups, or the file, changed. */
	recheck(): void {
		for (const session of [...this.#running.keys()]) {
			this.#watch(session);
		}
	}

	wrap(inner: WorkerRunner): WorkerRunner {
		// What started before this plugin was loaded.
		for (const session of Object.keys(inner.state()) as SessionId[]) {
			this.#running.set(session, this.#running.get(session) ?? new AbortController());
		}

		return {
			start: async (address, context) => {
				const { session } = address.params;

				if (this.#checks.isOn()) {
					await this.#checks.settle(session, context);
				}

				this.#watch(session);

				return inner.start(address, context);
			},
			stop: async (session) => {
				this.#end(session);

				return inner.stop(session);
			},
			retry: (session) => {
				inner.retry(session);
			},
			remove: async (session, context) => {
				this.#end(session);

				return inner.remove(session, context);
			},
			stored: async (context) => inner.stored(context),
			state: () => inner.state(),
			pids: () => inner.pids(),
			reload: async (context) => inner.reload(context),
		};
	}

	end(): void {
		for (const session of [...this.#running.keys()]) {
			this.#end(session);
		}
	}

	#end(session: SessionId): void {
		this.#running.get(session)?.abort();
		this.#running.delete(session);
	}

	#watch(session: SessionId): void {
		this.#end(session);
		const abort = new AbortController();
		this.#running.set(session, abort);

		if (this.#checks.isOn()) {
			void this.#follow(session, withAbortSignal(abort.signal, BACKGROUND_CONTEXT));
		}
	}

	async #follow(session: SessionId, context: Context): Promise<void> {
		const isOver = (): boolean => context.abortSignal?.aborted === true;

		while (!isOver()) {
			try {
				if ((await this.#checks.check(session, CHECK_MS, context)) === "kept off") {
					return;
				}
			} catch (error) {
				if (!isOver()) {
					reportError("pedroklein.oidc: checking who may write in a session", error, context);
					await sleep(CHECK_MS, BACKGROUND_CONTEXT);
				}
			}
		}
	}
}
