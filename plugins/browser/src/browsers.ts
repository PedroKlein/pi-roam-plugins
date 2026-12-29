// What the server knows of each conversation's browser, by its name (`browserName`): who drives it by hand, its tabs, its window's size, what was done in
// it lately, the dialog its page waits on, the person's help an agent asked for and how it closed. Told to each watcher, and waited for by the agents' calls.
// Kept in memory: a reload or restart lets go of every browser.
import type { PersonId, Static } from "@earendil-works/pi-roam/v1";
import type { ClosedBrowser, PageDialog, Step, StepInput, TabRow } from "../contract.ts";
import type { SizeName } from "./sizes.ts";

/** A person driving a browser. */
export interface Driving {
	readonly person: PersonId;
	readonly name: string;
}

/** A browser as the server knows it. */
export interface BrowserState {
	readonly driver: Driving | null;
	/** Who asks the driver for control, the first first. */
	readonly askers: readonly Driving[];
	readonly tabs: Tabs;
	readonly size: SizeName;
	readonly steps: Static<typeof Step>[];
	readonly dialog: Static<typeof PageDialog> | null;
	readonly closed: Static<typeof ClosedBrowser> | null;
	readonly asked: string | null;
	/** The app it was started in (`null`: agent-browser's own); not known of one that ran before the server did. */
	readonly app?: string | null;
	/** Whether it runs as a window on its machine. */
	readonly window: boolean;
}

type Tabs = Static<typeof TabRow>[];
type Listener = (state: BrowserState) => void;

const STEPS_KEPT = 50;
/** How long a driver may be without the live view: a reload or a lost connection is back sooner. */
const GONE_AFTER_MS = 10_000;

const START: BrowserState = {
	driver: null,
	askers: [],
	tabs: [],
	size: "desktop",
	steps: [],
	dialog: null,
	closed: null,
	asked: null,
	window: false,
};

const states = new Map<string, BrowserState>();
const listeners = new Map<string, Set<Listener>>();
const views = new Map<string, number>();
const leaving = new Map<string, ReturnType<typeof setTimeout>>();

/** Browser `browser` now. */
export function browserState(browser: string): BrowserState {
	return states.get(browser) ?? START;
}

/** Changes what is known of browser `browser`, telling its watchers. */
export function changeBrowser(browser: string, change: Partial<BrowserState>): void {
	const next = { ...browserState(browser), ...change };
	states.set(browser, next);

	for (const listener of listeners.get(browser) ?? []) {
		listener(next);
	}
}

/** `driver` drives browser `browser` by hand, whoever did before, until they hand it back or stop viewing it. */
export function drive(browser: string, driver: Driving): void {
	const askers = browserState(browser).askers.filter(({ person }) => person !== driver.person);
	changeBrowser(browser, { driver, askers });
	letGoUnlessViewed(browser, driver.person);
}

/** Nobody drives browser `browser` any more, so there is nobody to ask for it. */
export function letGo(browser: string): void {
	changeBrowser(browser, { driver: null, askers: [] });
}

/** `asker` asks whoever drives browser `browser` for control. */
export function askControl(browser: string, asker: Driving): void {
	const { driver, askers } = browserState(browser);

	if (driver !== null && [driver, ...askers].every(({ person }) => person !== asker.person)) {
		changeBrowser(browser, { askers: [...askers, asker] });
	}
}

/** Gives control of browser `browser` to `person`, who asked for it, or answers them no. */
export function answerAsker(browser: string, person: PersonId, give: boolean): void {
	const { askers } = browserState(browser);
	const asker = askers.find((each) => each.person === person);

	if (give && asker !== undefined) {
		drive(browser, asker);
	} else {
		changeBrowser(browser, { askers: askers.filter((each) => each !== asker) });
	}
}

/** `person` views browser `browser` live; answers the stop. */
export function viewBrowser(browser: string, person: string): () => void {
	const view = viewOf(browser, person);
	views.set(view, (views.get(view) ?? 0) + 1);

	return () => {
		const left = (views.get(view) ?? 1) - 1;

		if (left > 0) {
			views.set(view, left);
		} else {
			views.delete(view);
			letGoUnlessViewed(browser, person);
		}
	};
}

/** Lets go of browser `browser` if `person` drives it and doesn't view it for a while: the agents would wait for no one. */
function letGoUnlessViewed(browser: string, person: string): void {
	const view = viewOf(browser, person);
	clearTimeout(leaving.get(view));

	leaving.set(
		view,
		setTimeout(() => {
			leaving.delete(view);

			if (views.has(view)) {
				return;
			}

			const { driver, askers } = browserState(browser);

			if (driver?.person === person) {
				letGo(browser);
			} else if (askers.some((each) => each.person === person)) {
				changeBrowser(browser, { askers: askers.filter((each) => each.person !== person) });
			}
		}, GONE_AFTER_MS).unref(),
	);
}

function viewOf(browser: string, person: string): string {
	return JSON.stringify([browser, person]);
}

/** Calls `listener` at each change of browser `browser`; answers the stop. */
export function watchBrowser(browser: string, listener: Listener): () => void {
	const set = listeners.get(browser) ?? new Set();
	set.add(listener);
	listeners.set(browser, set);

	return () => {
		set.delete(listener);

		if (set.size === 0) {
			listeners.delete(browser);
		}
	};
}

/** Adds a step to browser `browser`. A page error is told more than once: the repeats are left out. */
export function addStep(browser: string, step: Static<typeof StepInput>): void {
	const { steps, tabs } = browserState(browser);

	if (step.kind === "error") {
		const errors = steps.slice(steps.findLastIndex(({ kind }) => kind !== "error") + 1);

		if (errors.some(({ label }) => label === step.label)) {
			return;
		}
	}

	const next = { ...step, id: (steps.at(-1)?.id ?? 0) + 1, at: Date.now() };
	changeBrowser(browser, { steps: [...steps, next].slice(-STEPS_KEPT), tabs: titled(tabs, tabs, [next]) });
}

/** Sets the tabs as the browser tells them, keeping the titles known: it tells them before their pages have loaded. */
export function setTabs(browser: string, told: Tabs): void {
	const { tabs: before, steps } = browserState(browser);
	changeBrowser(browser, { tabs: titled(told, before, steps) });
}

function titled(rows: Tabs, before: Tabs, steps: BrowserState["steps"]): Tabs {
	return rows.map((row) => {
		const step = steps.findLast(({ kind, url }) => (kind === "open" || kind === "tab") && url === row.url);
		const known = before.find(({ tab, url, title }) => tab === row.tab && url === row.url && title !== row.title);

		return { ...row, title: known?.title ?? step?.label ?? row.title };
	});
}

/** Browser `browser` runs no more, closed by an agent or not. */
export function browserClosed(browser: string, byAgent: boolean): void {
	const { tabs, steps, closed } = browserState(browser);
	const active = tabs.find((tab) => tab.active);
	const opened = steps.findLast(({ kind }) => kind === "open");
	const last = active ?? closed ?? { title: opened?.label ?? "", url: opened?.url ?? "" };

	changeBrowser(browser, {
		tabs: [],
		dialog: null,
		window: false,
		closed: {
			at: closed?.at ?? Date.now(),
			byAgent: byAgent || closed?.byAgent === true,
			title: last.title,
			url: last.url,
		},
	});
}

/** Resolves once no one drives browser `browser`; rejects when `signal` aborts first. */
export async function untilFree(browser: string, signal: AbortSignal | undefined): Promise<void> {
	if (browserState(browser).driver === null) {
		return;
	}

	const { promise, resolve, reject } = Promise.withResolvers<undefined>();

	const stop = watchBrowser(browser, ({ driver }) => {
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
