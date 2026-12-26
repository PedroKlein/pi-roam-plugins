// What the server knows of each session's browser: who drives it by hand, its tabs, its window's size, what was done in
// it lately, the dialog its page waits on, the person's help an agent asked for and how it closed. Told to each watcher, and waited for by the agents' calls.
// Kept in memory: a reload or restart lets go of every browser.
import type { Static } from "@earendil-works/pi-roam/v1";
import type { ClosedBrowser, PageDialog, Step, StepInput, TabRow } from "../contract.ts";
import type { SizeName } from "./sizes.ts";

/** A person driving a session's browser. */
export interface Driving {
	readonly person: string;
	readonly name: string;
}

/** A session's browser as the server knows it. */
export interface BrowserState {
	readonly driver: Driving | null;
	readonly tabs: Tabs;
	readonly size: SizeName;
	readonly steps: Static<typeof Step>[];
	readonly dialog: Static<typeof PageDialog> | null;
	readonly closed: Static<typeof ClosedBrowser> | null;
	readonly asked: string | null;
}

type Tabs = Static<typeof TabRow>[];
type Listener = (state: BrowserState) => void;

const STEPS_KEPT = 50;

const START: BrowserState = {
	driver: null,
	tabs: [],
	size: "desktop",
	steps: [],
	dialog: null,
	closed: null,
	asked: null,
};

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

/** Adds a step to session `session`'s browser. A page error is told more than once: the repeats are left out. */
export function addStep(session: string, step: Static<typeof StepInput>): void {
	const { steps, tabs } = browserState(session);

	if (step.kind === "error") {
		const errors = steps.slice(steps.findLastIndex(({ kind }) => kind !== "error") + 1);

		if (errors.some(({ label }) => label === step.label)) {
			return;
		}
	}

	const next = { ...step, id: (steps.at(-1)?.id ?? 0) + 1, at: Date.now() };
	changeBrowser(session, { steps: [...steps, next].slice(-STEPS_KEPT), tabs: titled(tabs, tabs, [next]) });
}

/** Sets the tabs as the browser tells them, keeping the titles known: it tells them before their pages have loaded. */
export function setTabs(session: string, told: Tabs): void {
	const { tabs: before, steps } = browserState(session);
	changeBrowser(session, { tabs: titled(told, before, steps) });
}

function titled(rows: Tabs, before: Tabs, steps: BrowserState["steps"]): Tabs {
	return rows.map((row) => {
		const step = steps.findLast(({ kind, url }) => (kind === "open" || kind === "tab") && url === row.url);
		const known = before.find(({ tab, url, title }) => tab === row.tab && url === row.url && title !== row.title);

		return { ...row, title: known?.title ?? step?.label ?? row.title };
	});
}

/** Session `session`'s browser runs no more, closed by an agent or not. */
export function browserClosed(session: string, byAgent: boolean): void {
	const { tabs, steps, closed } = browserState(session);
	const active = tabs.find((tab) => tab.active);
	const opened = steps.findLast(({ kind }) => kind === "open");
	const last = active ?? closed ?? { title: opened?.label ?? "", url: opened?.url ?? "" };

	changeBrowser(session, {
		tabs: [],
		dialog: null,
		closed: {
			at: closed?.at ?? Date.now(),
			byAgent: byAgent || closed?.byAgent === true,
			title: last.title,
			url: last.url,
		},
	});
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
