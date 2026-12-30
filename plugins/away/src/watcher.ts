// Follows the owner's sessions, requests and settings as the owner sees them, with or without a page open, and decides
// what alerts and whether the Mac stays awake.
import {
	type Context,
	type Ctx,
	type JsonValue,
	PI_WORKSPACE,
	type PiRoamPrincipal,
	type Preference,
	Request,
	RequestInbox,
	type RequestView,
	reportError,
	reportWarning,
	SelectionList,
	type SelectionRow,
	type SessionId,
	type Static,
	sessionOf,
	untilAborted,
	type Watchable,
	Workspace,
	type WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { MyPreferences, readPreferenceValue } from "@earendil-works/pi-roam/v1/preferences";
import { type ServerRuntime, Things } from "@earendil-works/pi-roam/v1/server";
import { SessionControl } from "@earendil-works/pi-roam/v1/sessions";
import {
	AlertText,
	AskAlerts,
	type Awake,
	AwakeUntil,
	AwakeWhile,
	BatteryFloor,
	INBOX,
	type Opened,
	PausedUntil,
	type Place,
	PREFERENCES,
	RunAlerts,
	Sessions,
} from "../contract.ts";
import { Keeper } from "./awake.ts";
import { breakEnds, Focusing, focusEnds, Pacing } from "./focusing.ts";
import type { Alert, Helper } from "./helper.ts";
import { type QuickAnswer, quickAnswers } from "./quick-answers.ts";
import { type Ended, isMuted, Runs, workingIn } from "./runs.ts";

/** Time for a page to show an answer or a form before it alerts, and for several to join into one alert. */
const SETTLE_MS = 3000;

/** The battery, and times that run out, are looked at this often. */
const CHECK_MS = 30_000;

const LONG_RUN_MS = 60_000;
const BODY_MAX = 200;

type RequestRow = Static<typeof RequestView>;

interface Shown {
	readonly place: Place;
	readonly about: readonly Ended[];
	readonly answers: readonly QuickAnswer[];
}

export interface WatcherOptions {
	readonly runtime: ServerRuntime;
	readonly helper: Helper;
	/** Where the owner's focused windows are: session ids, or `INBOX`. */
	readonly looking: Watchable<readonly string[]>;
	readonly awake: (next: Awake) => void;
	readonly opened: (next: Opened) => void;
}

/** Watches as the Pi's owner until `context` ends. */
export async function watchAsOwner(options: WatcherOptions, context: Context): Promise<void> {
	const { host } = options.runtime;
	const person = await host.root(async (root) => (await root.get(Things, {})).owner({}, root), context);

	await host.root(async (ctx) => new Watcher(options, ctx).run(), context, {
		principal: { kind: "person", person, name: "" },
	});
}

class Watcher {
	readonly #options: WatcherOptions;
	readonly #ctx: Ctx<PiRoamPrincipal>;
	readonly #settings = new Map<string, unknown>();
	readonly #runs = new Runs();
	readonly #keeper = new Keeper();
	readonly #shown = new Map<string, Shown>();
	/** When a focused window last showed a session, for those no window shows now. */
	readonly #lookedAt = new Map<string, number>();
	#looking: readonly string[] = [];
	#rows: readonly SelectionRow[] = [];
	#open: readonly RequestRow[] = [];
	#seen: ReadonlySet<string> | undefined;
	readonly #finished: Ended[] = [];
	readonly #asked: string[] = [];
	#settling: NodeJS.Timeout | undefined;
	#keeping = Promise.resolve();

	constructor(options: WatcherOptions, ctx: Ctx<PiRoamPrincipal>) {
		this.#options = options;
		this.#ctx = ctx;
	}

	async run(): Promise<void> {
		this.#options.helper.onPick((id, button) => {
			this.#picked(id, button).catch((error: unknown) => {
				reportError("away: answering from an alert", error, this.#ctx);
			});
		});

		const check = setInterval(() => {
			this.#keep();
		}, CHECK_MS);

		try {
			await Promise.all(
				[...PREFERENCES, Focusing, Pacing].map(async (preference) => this.#followSetting(preference)),
			);

			await this.#followLooking();
			await this.#followSessions();
			await this.#followRequests();
			await untilAborted(this.#ctx);
		} finally {
			clearInterval(check);
			clearTimeout(this.#settling);
			this.#keeper.release();
		}
	}

	async #followSetting(preference: Preference): Promise<void> {
		const { current } = await this.#ctx.get(MyPreferences, { key: preference.name });
		const watch = await current.watch(this.#ctx);

		const take = (value: typeof watch.value) => {
			this.#settings.set(preference.name, readPreferenceValue(preference, value));
			this.#keep();
		};

		take(watch.value);

		watch.start(async (call) => {
			if (call.kind === "value") {
				take(call.value);
			}

			return Promise.resolve();
		});
	}

	async #followLooking(): Promise<void> {
		const watch = await this.#options.looking.watch(this.#ctx);
		this.#looking = watch.value;

		watch.start(async (call) => {
			if (call.kind === "value") {
				for (const at of this.#looking) {
					this.#lookedAt.set(at, Date.now());
				}

				this.#looking = call.value;
				this.#forget();
			}

			return Promise.resolve();
		});
	}

	async #followSessions(): Promise<void> {
		const { list } = await this.#ctx.get(SelectionList, {
			screen: Sessions.name,
			selection: Sessions.name,
			workspace: PI_WORKSPACE,
		});

		const watch = await list.watch(this.#ctx);

		const take = (rows: readonly SelectionRow[]) => {
			this.#rows = rows;
			const ended = this.#runs.ended(rows, Date.now());

			if (ended.length > 0) {
				this.#finished.push(...ended);
				this.#settle();
			}

			this.#forget();
			this.#keep();
		};

		take(watch.value.rows);

		watch.start(async (call) => {
			if (call.kind === "value") {
				take(call.value.rows);
			}

			return Promise.resolve();
		});
	}

	async #followRequests(): Promise<void> {
		const inbox = await this.#ctx.get(RequestInbox, {});
		const watch = await inbox.revision.watch(this.#ctx);

		const look = async () => {
			this.#open = (await inbox.actionablePage({ limit: 100 }, this.#ctx)).rows;
			const before = this.#seen;
			this.#seen = new Set(this.#open.map(({ request }) => request));
			// Those open before the plugin started are the Inbox's to show.
			const asked = before === undefined ? [] : [...this.#seen].filter((request) => !before.has(request));

			if (asked.length > 0) {
				this.#asked.push(...asked);
				this.#settle();
			}

			this.#forget();
		};

		watch.start(look);
		await look();
	}

	#setting<T extends JsonValue>(preference: Preference<T>): T {
		// `#followSetting` stored it as `readPreferenceValue` checked it, and `run` reads no setting before.
		return (this.#settings.get(preference.name) ?? preference.default) as T;
	}

	#keep(): void {
		const { runtime, awake } = this.#options;

		this.#keeping = this.#keeping
			.then(async () => {
				if (this.#ended()) {
					return;
				}

				const state = await this.#keeper.update(
					{
						// A session whose worker stopped, by a crash or while its question waits, still reads as working.
						working: workingIn(this.#rows).filter(
							(session) => runtime.currentWorker(sessionOf(session)) !== undefined,
						).length,
						whileWorking: this.#setting(AwakeWhile) === "working",
						until: this.#setting(AwakeUntil),
						batteryFloor: this.#setting(BatteryFloor),
					},
					Date.now(),
				);

				if (this.#ended()) {
					this.#keeper.release();
				} else {
					awake(state);
				}
			})
			.catch((error: unknown) => {
				reportError("away: keeping the Mac awake", error, this.#ctx);
			});
	}

	#ended(): boolean {
		return this.#ctx.abortSignal?.aborted === true;
	}

	#settle(): void {
		clearTimeout(this.#settling);

		this.#settling = setTimeout(() => {
			this.#alert().catch((error: unknown) => {
				reportError("away: alerting", error, this.#ctx);
			});
		}, SETTLE_MS);
	}

	async #alert(): Promise<void> {
		// A session that ended twice meanwhile alerts for the last time only.
		const ended = [...new Map(this.#finished.splice(0).map((run) => [run.session, run])).values()];
		const asked = this.#asked.splice(0);

		if (this.#setting(PausedUntil) > Date.now()) {
			return;
		}

		const runs = this.#setting(RunAlerts);
		const least = runs === "long" ? LONG_RUN_MS : 0;

		const unseen = ended.filter(
			(run) =>
				runs !== "none" &&
				run.ms >= least &&
				!isMuted(this.#rowOf(run.session)) &&
				!this.#isLeftOut(run.session) &&
				!this.#hasSeen(run),
		);

		if (this.#setting(AskAlerts)) {
			for (const row of this.#open) {
				if (asked.includes(row.request) && !this.#isQuiet(row)) {
					await this.#alertRequest(row);
				}
			}
		}

		const [first, second] = unseen;

		if (first !== undefined && second === undefined) {
			await this.#alertRun(first);
		} else if (first !== undefined) {
			await this.#alertRuns(first, unseen);
		}
	}

	#isQuiet({ workspace }: RequestRow): boolean {
		return (
			this.#looking.includes(INBOX) ||
			this.#looking.includes(workspace) ||
			this.#isLeftOut(workspace) ||
			isMuted(this.#rowOf(workspace))
		);
	}

	/** Whether the owner focuses on other sessions or takes a break: ADHD tells of this one once they are back. */
	#isLeftOut(session: WorkspaceId): boolean {
		const focus = this.#setting(Focusing);

		const isBreak = breakEnds(focus, this.#setting(Pacing)) > Date.now();

		return isBreak || (focusEnds(focus) > Date.now() && focus?.sessions.some((each) => each === session) !== true);
	}

	/**
	 * Whether a focused window showed the session since the run ended. Roam's own read mark won't do: it is also set by a
	 * window left open behind another app.
	 */
	#hasSeen({ session, endedAt }: Ended): boolean {
		return this.#looking.includes(session) || (this.#lookedAt.get(session) ?? 0) >= endedAt;
	}

	async #alertRequest(row: RequestRow): Promise<void> {
		const withText = this.#setting(AlertText);
		const answers = withText ? quickAnswers(row.type, row.input) : [];
		const session = this.#rowOf(row.workspace);

		this.#show(
			{
				id: `request:${row.request}`,
				title: session?.name ?? row.place,
				subtitle: session === undefined ? "" : await this.#placeName(session.parent),
				body: withText ? cut(row.description) : "Waiting for your answer.",
				sound: true,
				buttons: answers.length === 0 ? [] : [...answers.map(({ label }) => label), "Open"],
			},
			{ place: { session: row.workspace, request: row.request }, about: [], answers },
		);
	}

	async #alertRun(run: Ended): Promise<void> {
		this.#show(
			{
				id: `run:${run.session}`,
				title: run.name,
				subtitle: [await this.#placeName(run.parent), duration(run.ms)].filter((part) => part !== "").join(" · "),
				body: await this.#outcome(run),
				sound: false,
				buttons: [],
			},
			{ place: { session: run.session, request: null }, about: [run], answers: [] },
		);
	}

	async #alertRuns(first: Ended, runs: readonly Ended[]): Promise<void> {
		const places = new Set(await Promise.all(runs.map(async ({ parent }) => this.#placeName(parent))));
		const failed = runs.filter((run) => run.failed !== undefined).length;

		this.#show(
			{
				id: `runs:${first.session}:${String(first.endedAt)}`,
				title: `${String(runs.length)} sessions finished${failed === 0 ? "" : `, ${String(failed)} with an error`}`,
				subtitle: [...places].join(", "),
				body: cut(runs.map(({ name }) => name).join(" · ")),
				sound: false,
				buttons: [],
			},
			{ place: { session: first.session, request: null }, about: runs, answers: [] },
		);
	}

	async #outcome(run: Ended): Promise<string> {
		const withText = this.#setting(AlertText);

		if (run.failed !== undefined) {
			return withText && run.failed !== "" ? cut(`Stopped: ${run.failed}`) : "Stopped on an error.";
		}

		return (withText ? await this.#firstLine(sessionOf(run.session)) : undefined) ?? "Finished.";
	}

	/** The newest answer's first line of words. */
	async #firstLine(session: SessionId): Promise<string | undefined> {
		try {
			const { answers } = await this.#options.runtime.host.root(
				async (root) => (await root.get(SessionControl, { session })).answer({ entries: 20 }, root),
				this.#ctx,
			);

			const line = answers
				.at(-1)
				?.text.split("\n")
				.map((text) => text.replace(/^[#>*\-\s]+/, "").replace(/\*\*|`/g, ""))
				.find((text) => text !== "");

			return line === undefined ? undefined : cut(line);
		} catch (error) {
			reportWarning(`away: the answer can't be read: ${String(error)}`, this.#ctx);

			return undefined;
		}
	}

	async #placeName(workspace: WorkspaceId): Promise<string> {
		try {
			return (await (await this.#ctx.get(Workspace, { workspace })).info.watch(this.#ctx)).value.name;
		} catch {
			return "";
		}
	}

	#show(alert: Alert, shown: Shown): void {
		this.#shown.set(alert.id, shown);
		this.#options.helper.show(alert);
	}

	/** Takes back the alerts whose sessions were seen or whose requests are settled. */
	#forget(): void {
		const gone = [...this.#shown]
			.filter(([, { place, about }]) =>
				place.request !== null
					? !this.#open.some(({ request }) => request === place.request)
					: about.every((run) => this.#hasSeen(run)),
			)
			.map(([id]) => id);

		if (gone.length > 0) {
			for (const id of gone) {
				this.#shown.delete(id);
			}

			this.#options.helper.remove(gone);
		}
	}

	async #picked(id: string, button: number | undefined): Promise<void> {
		const shown = this.#shown.get(id);

		if (shown === undefined) {
			return;
		}

		const quick = button === undefined ? undefined : shown.answers[button];

		if (quick !== undefined && shown.place.request !== null) {
			const request = await this.#ctx.get(Request, { request: shown.place.request });
			await request.answer?.({ answer: quick.answer }, this.#ctx);

			return;
		}

		this.#shown.delete(id);
		this.#options.opened({ place: this.#unreadOf(shown), at: Date.now() });
	}

	/** Several finished sessions open at the first one still unseen. */
	#unreadOf({ place, about }: Shown): Place {
		const unread = about.find((run) => !this.#hasSeen(run));

		return unread === undefined ? place : { session: unread.session, request: null };
	}

	#rowOf(session: WorkspaceId): SelectionRow | undefined {
		return this.#rows.find(({ row }) => row === session);
	}
}

function cut(text: string): string {
	return text.length <= BODY_MAX ? text : `${text.slice(0, BODY_MAX - 1)}…`;
}

function duration(ms: number): string {
	const minutes = Math.round(ms / 60_000);

	if (minutes < 1) {
		return "";
	}

	return minutes < 60 ? `${String(minutes)} min` : `${String(Math.floor(minutes / 60))} h ${String(minutes % 60)} min`;
}
