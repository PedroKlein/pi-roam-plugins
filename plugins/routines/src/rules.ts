// A routine's rules on the server: whether it is on and as whom, what its runs may use, and the one step that starts,
// follows and ends its runs. What it decides is stored before it acts, so a restart goes on where it was.
import {
	arr,
	type FacetHost,
	forbidden,
	int,
	invalid,
	obj,
	type PiRoamPrincipal,
	Request,
	type RequestId,
	reportError,
	type SessionId,
	type Static,
	str,
	type ThingId,
	ThingsList,
	until,
	Workspace,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import type { Location } from "@earendil-works/pi-roam/v1/harness";
import {
	RequestOutcomeOf,
	raiseAsServer,
	ServerRuntime,
	setRowFacts,
	type ThingImplementArgs,
	Things,
	thingAs,
	thingServer,
} from "@earendil-works/pi-roam/v1/server";
import { MachineConnections } from "@earendil-works/pi-roam/v1/server/environments";
import {
	Condition,
	type Copy,
	LEAST,
	Paused,
	type PausedWhy,
	Room,
	Routine,
	type RoutineSummary,
	Rules,
	type RulesId,
	Run,
	Setup,
	Status,
	type StopAnswer,
	Trigger,
	UNUSED,
	type Values,
	type Who,
	Work,
} from "../contract.ts";
import { routinesPlugin } from "../plugin.ts";
import { valuesOf, valuesProblem } from "./blanks.ts";
import { Clock } from "./clock.ts";
import { copyFor, dropCopy } from "./copies.ts";
import { asPerson, mayMakeIn, type ServerCtx, whoIs } from "./people.ts";
import {
	changed,
	type Ending,
	ended,
	failuresInARow,
	goingOn,
	isEnded,
	isOpen,
	nextRuns,
	overLimit,
	startedIn,
	withAsked,
	withStarts,
} from "./runs.ts";
import { tellOf } from "./telling.ts";

const FOLLOW_MS = 2000;
const PAUSED_MS = 5000;
const CLOSE_AGAIN_MS = 30_000;

/** For a run a person starts although its check holds it back. */
const NOTHING_FOUND = "Its check found nothing to do. A person started it anyway.";

/** Two looks at a run further apart than this had a sleeping machine between them. */
const GAP_MS = 60_000;

/** Older runs' sessions are archived, from where a person can restore them. */
const SESSIONS_KEPT = 20;

const Book = obj({
	status: Status,
	looked: int(),
	runs: arr(Run),
	/** What lists were told of it last. */
	told: str(),
});

type Book = Static<typeof Book>;

const NOBODY: Status = {
	on: false,
	as: { person: "" as Who["person"], name: "" },
	paused: null,
	next: 0,
	starts: [],
	does: [],
};

const OLD = {
	values: [],
	asker: null,
	report: "",
	told: true,
	followedAt: 0,
	copy: null,
	room: null,
	branch: "",
} satisfies Partial<Run>;

const BookValue = routinesPlugin.thingValue(Rules, "book", {
	version: 4,
	schema: Book,
	empty: { status: NOBODY, looked: 0, runs: [], told: "" },
	migrate: (old) => {
		const { followed, runs, ...book } = old as unknown as Omit<Book, "runs"> & {
			readonly followed: number;
			readonly runs: readonly Omit<Run, keyof typeof OLD>[];
		};

		return { ...book, runs: runs.map((run) => ({ ...OLD, followedAt: followed, ...run })) };
	},
});

const SetupValue = routinesPlugin.thingValue(Rules, "setup", {
	version: 5,
	schema: Setup,
	empty: LEAST,
	migrate: (old) => ({ ...UNUSED, ...(old as unknown as Setup) }),
});

const NotesValue = routinesPlugin.thingValue(Rules, "notes", { version: 1, schema: str(), empty: "" });

/** Serves every routine's rules. */
export function serveRules(host: FacetHost<PiRoamPrincipal>): void {
	thingServer(host, Rules, {
		values: [BookValue, SetupValue, NotesValue],
		making: async ({ thing, workspace, input }, ctx) => {
			const status = { ...NOBODY, on: input.on, as: await whoIs(input.person, ctx) };
			const at = Date.now();

			await SetupValue.start(thing, input.setup, ctx);
			await BookValue.start(thing, { status, looked: at, runs: [], told: "" }, ctx);
			await (await ctx.get(Clock, {})).set({ thing, workspace, kind: "routine", at }, ctx);
		},
		implement: rulesOf,
	});
}

function rulesOf({ thing, workspace, caller, self }: ThingImplementArgs<typeof Rules.contract, RulesId>) {
	const book = BookValue.at(self, thing);
	const setup = SetupValue.at(self, thing);
	const notes = NotesValue.at(self, thing);
	const clock = self.get(Clock, {});
	const runtime = self.registry(ServerRuntime);
	const machines = self.registry(MachineConnections);
	const asTrigger = thingAs(self, Trigger);
	const asWork = thingAs(self, Work);
	const asCondition = thingAs(self, Condition);
	const asRoom = thingAs(self, Room);

	const asServer = async <T>(work: (ctx: ServerCtx) => Promise<T>, ctx: ServerCtx): Promise<T> =>
		runtime.value.host.root(work, ctx);

	const write = async (change: (now: Book) => Partial<Book>, ctx: ServerCtx): Promise<void> => {
		await book.update((now) => ({ ...now, ...change(now) }), ctx);
	};

	const writeRun = async (id: string, change: (run: Run) => Run, ctx: ServerCtx): Promise<void> =>
		write(({ runs }) => ({ runs: changed(runs, id, change) }), ctx);

	/** Writes, and has the step come at once. */
	const act = async (change: (now: Book) => Partial<Book>, ctx: ServerCtx): Promise<null> => {
		await write(change, ctx);
		await clock.set({ thing, workspace, kind: "routine", at: Date.now() }, ctx);

		return null;
	};

	const me = async (ctx: ServerCtx): Promise<Who> => {
		if (caller.kind !== "person") {
			throw forbidden("Only a person does this.");
		}

		return whoIs(caller.person, ctx);
	};

	/** The open run whose agents call. */
	const ownRun = (): Run => {
		const run =
			caller.kind === "agent" ? book.value.value.runs.find(({ session }) => session === caller.session) : undefined;

		if (run === undefined || !isOpen(run)) {
			throw forbidden("Only a run of this routine does this, while it runs.");
		}

		return run;
	};

	/** Refuses a run that couldn't go well with `values`. */
	const mayStart = (values: Values): void => {
		const problem = valuesProblem(setup.value.value.blanks, values);

		if (problem !== undefined) {
			throw invalid("args", problem);
		}

		if (book.value.value.status.paused !== null) {
			throw invalid("args", "It paused itself. Turn it on first.");
		}
	};

	const kindsOf = async (kind: string, ctx: ServerCtx): Promise<readonly ThingId[]> => {
		const { list } = await ctx.get(ThingsList, { workspace, kind: kind as typeof Rules.name, from: "here" });

		return (await until(list, () => true, ctx)).rows.map((row) => row.thing);
	};

	const labelled = async (
		things: readonly ThingId[],
		label: (thing: ThingId) => Promise<string>,
	): Promise<Status["starts"]> => Promise.all(things.map(async (each) => ({ thing: each, label: await label(each) })));

	const workOf = async (work: ThingId, ctx: ServerCtx) => {
		const held = withTicks(await asWork({ workspace, thing: work as never }, ctx), "work");

		if (held === undefined) {
			throw new Error("What this routine does isn't there now.");
		}

		return held;
	};

	/** Asks every trigger what happened, and books it with the time of the next look in one write. */
	const look = async (ctx: ServerCtx): Promise<void> => {
		const now = Date.now();
		const { looked, status } = book.value.value;
		const triggers = await kindsOf(Trigger.name, ctx);
		const works = await kindsOf(Work.name, ctx);

		const said: {
			readonly trigger: ThingId;
			readonly starts: Parameters<typeof withStarts>[2];
			readonly again: number;
		}[] = [];

		const starts = await labelled(triggers, async (trigger) => {
			const held = await asTrigger({ workspace, thing: trigger as never }, ctx);

			if (status.on) {
				said.push({ trigger, ...((await held.look?.({ since: looked, now }, ctx)) ?? { starts: [], again: 0 }) });
			}

			return held.label?.value ?? "";
		});

		const does = await labelled(
			works,
			async (work) => (await asWork({ workspace, thing: work as never }, ctx)).label?.value ?? "",
		);

		const next = Math.min(...said.map(({ again }) => again).filter((again) => again > 0));

		await write((was) => {
			if (!was.status.on) {
				return { status: { ...was.status, starts, does, next: 0 } };
			}

			return {
				status: { ...was.status, starts, does, next: Number.isFinite(next) ? next : 0 },
				looked: now,
				runs: said.reduce((runs, each) => withStarts(runs, each.trigger, each.starts), was.runs),
			};
		}, ctx);
	};

	/** What the run is told, or nothing when a condition holds it back. */
	const askedOf = async (
		run: Run,
		person: Who["person"],
		values: Values,
		ctx: ServerCtx,
	): Promise<string | undefined> => {
		const told = [run.text];

		for (const each of await kindsOf(Condition.name, ctx)) {
			const held = withTicks(await asCondition({ workspace, thing: each as never }, ctx), "work");

			if (held === undefined) {
				throw new Error("it isn't there now");
			}

			const { go, text } = await held.ask({ run: run.run, person, values, at: setup.value.value.at ?? null }, ctx);

			if (!go && run.trigger !== null) {
				return undefined;
			}

			told.push(go ? text : `${text}\n${NOTHING_FOUND}`.trim());
		}

		return told.filter((text) => text !== "").join("\n\n");
	};

	const settled = async ({ run, state }: Run, ctx: ServerCtx): Promise<void> => {
		const well = state === "done" || state === "nothing";

		for (const each of await kindsOf(Condition.name, ctx)) {
			await withTicks(await asCondition({ workspace, thing: each as never }, ctx), "work")?.settled(
				{ run, well },
				ctx,
			);
		}
	};

	const begin = async (run: Run, ctx: ServerCtx): Promise<void> => {
		const { as, does } = book.value.value.status;
		const { parent } = (await ctx.get(Workspace, { workspace })).info.value;
		const [work] = does;

		if (parent === null || !(await mayMakeIn(parent, as.person, ctx))) {
			await pause("person", ctx);

			return;
		}

		if (work === undefined) {
			await writeRun(run.run, (now) => ended(now, "failed", "This routine has nothing to do yet"), ctx);

			return;
		}

		const { blanks } = setup.value.value;
		const values = valuesOf(blanks, run.values);
		const problem = valuesProblem(blanks, run.values);

		if (problem !== undefined) {
			await close(run, "failed", problem, 0, ctx);

			return;
		}

		let text: string | undefined;

		try {
			text = run.state === "starting" ? run.text : await askedOf(run, as.person, values, ctx);
		} catch (error) {
			await close(run, "failed", `The check failed: ${words(error)}`, 0, ctx);

			return;
		}

		if (text === undefined) {
			await write(({ runs }) => ({ runs: runs.filter((each) => each.run !== run.run || isEnded(each)) }), ctx);

			return;
		}

		await writeRun(run.run, (now) => (now.state === "waiting" ? { ...now, text, state: "starting" } : now), ctx);

		if (book.value.value.runs.find((each) => each.run === run.run)?.state !== "starting") {
			return;
		}

		try {
			const held = await workOf(work.thing, ctx);
			const at = await placeOf(run, as.person, ctx);

			if (at === undefined) {
				return;
			}

			const { session } = await held.begin(
				{ run: run.run, title: run.why, text, person: as.person, values, at },
				ctx,
			);

			await writeRun(run.run, (now) => (now.state === "starting" ? startedIn(now, session) : now), ctx);
		} catch (error) {
			await close(run, "failed", `Couldn't start: ${words(error)}`, 0, ctx);
		}
	};

	/** Where `run` works; nothing while its room gets ready. */
	const placeOf = async (run: Run, person: Who["person"], ctx: ServerCtx): Promise<Location | null | undefined> => {
		const { room, at = null } = setup.value.value;

		if (room === undefined) {
			return (await copyOf(run, person, ctx))?.at ?? at;
		}

		await writeRun(run.run, (now) => ({ ...now, room }), ctx);
		const { name } = (await ctx.get(Workspace, { workspace })).info.value;
		const opened = await (await roomOf(room, ctx)).open({ run: run.run, name, routine: workspace, person, at }, ctx);

		if (opened === null) {
			return undefined;
		}

		await writeRun(run.run, (now) => ({ ...now, branch: opened.branch }), ctx);

		return opened.at;
	};

	const roomOf = async (room: ThingId, ctx: ServerCtx) => {
		const held = withTicks(await asRoom({ workspace, thing: room as never }, ctx), "work");

		if (held === undefined) {
			throw new Error("the machine for its runs isn't there now");
		}

		return held;
	};

	/** Closes the rooms of ended runs. One that fails is tried again. */
	const closeRooms = async (ctx: ServerCtx): Promise<void> => {
		const { runs, status } = book.value.value;

		for (const { run, room } of runs.filter(isEnded)) {
			if (room !== null) {
				try {
					const held = await roomOf(room, ctx);
					const { branch } = await held.close({ run, routine: workspace, person: status.as.person }, ctx);
					await writeRun(run, (now) => ({ ...now, room: null, branch }), ctx);
				} catch (error) {
					reportError(`routines: closing the room of run ${run}`, error, ctx);
				}
			}
		}
	};

	/** The copy of the code `run` works in, when its routine wants one for each. */
	const copyOf = async (run: Run, person: Who["person"], ctx: ServerCtx): Promise<Copy | null> => {
		if (run.copy !== null || setup.value.value.apart !== true) {
			return run.copy;
		}

		const { name } = (await ctx.get(Workspace, { workspace })).info.value;
		const { at } = setup.value.value;
		const copy = await copyFor({ workspace, person, at, run: run.run, name }, machines.value, ctx);
		await writeRun(run.run, (now) => ({ ...now, copy, branch: copy.branch }), ctx);

		return copy;
	};

	const follow = async (run: Run, ctx: ServerCtx): Promise<void> => {
		const work = book.value.value.status.does[0];

		if (work === undefined) {
			await close(run, "failed", "What it did was removed while it ran", run.cost, ctx);

			return;
		}

		const held = await workOf(work.thing, ctx);
		const followed = await held.follow({ run: run.run, finished: run.said !== null }, ctx);

		if (followed.state !== "running" && followed.state !== "asks") {
			await close(run, followed.state, followed.note, followed.cost, ctx, followed.report);

			return;
		}

		const now = Date.now();

		const since = now - run.followedAt > GAP_MS ? 0 : now - run.followedAt;
		await writeRun(run.run, (each) => (isOpen(each) ? goingOn(each, followed, now, since) : each), ctx);

		const next = book.value.value.runs.find((each) => each.run === run.run);
		const over = next === undefined || !isOpen(next) ? undefined : overLimit(next, setup.value.value);

		if (over !== undefined) {
			await held.halt({ run: run.run }, ctx);
			await close(run, "failed", over, followed.cost, ctx);
		}
	};

	const close = async (
		{ run }: Run,
		state: Ending,
		note: string,
		cost: number,
		ctx: ServerCtx,
		report?: string,
	): Promise<void> => {
		await writeRun(run, (now) => (isEnded(now) ? now : ended(now, state, note, { cost, report })), ctx);
		const { runs, status } = book.value.value;

		if (status.on && failuresInARow(runs) >= setup.value.value.failures) {
			await pause("failures", ctx);
		}
	};

	const pause = async (why: PausedWhy, ctx: ServerCtx): Promise<void> => {
		await write(({ status }) => ({ status: { ...status, on: false, next: 0, paused: { why, request: null } } }), ctx);
	};

	/** While it is paused: asks the Editors, once, then does what one of them says. */
	const askAbout = async (ctx: ServerCtx): Promise<void> => {
		const { status, runs } = book.value.value;
		const { paused, as } = status;

		if (paused === null) {
			return;
		}

		if (paused.request === null) {
			const { name } = (await ctx.get(Workspace, { workspace })).info.value;
			const failed = runs.filter(({ state }) => state === "failed").slice(0, setup.value.value.failures);
			const said = paused.why === "failures" ? failed.map(({ note }) => note) : [];
			const input = { routine: workspace, name, why: paused.why, as: as.name, notes: said };
			const by = { kind: "plugin", plugin: routinesPlugin.name } as const;
			// The newest run names this pause, so one asked just before a crash is found again.
			const key = `${thing}:${runs[0]?.run ?? ""}:${paused.why}`;

			const { request } = await raiseAsServer(
				await ctx.get(Things, {}),
				Paused,
				{ workspace, input, why: "", by, key },
				ctx,
			);

			await write(
				(now) => (now.status.paused === null ? {} : { status: { ...now.status, paused: { ...paused, request } } }),
				ctx,
			);

			return;
		}

		const outcome = (await ctx.get(RequestOutcomeOf, { request: paused.request })).outcome.value;

		if (outcome.kind === "open") {
			return;
		}

		const [answer] = outcome.kind === "resolved" ? outcome.answers : [];

		if (answer?.answer === ("again" satisfies StopAnswer)) {
			const who = await whoIs(answer.person, ctx);
			await write((now) => resumed(now, who, paused.why), ctx);
		} else {
			await write(({ status: now }) => ({ status: { ...now, paused: null } }), ctx);
		}
	};

	/** Answers the question about a pause for the person who ended it on the page. */
	const settle = async (
		request: RequestId | null | undefined,
		answer: StopAnswer,
		who: Who,
		ctx: ServerCtx,
	): Promise<void> => {
		if (request !== null && request !== undefined) {
			await asPerson(
				runtime.value,
				who,
				async (mine) => (await mine.get(Request, { request })).answer?.({ answer }, mine),
				ctx,
			);
		}
	};

	/** Clears up after ended runs: the sessions of the older ones, and the copies of the code nobody works in. */
	const tidy = async (ctx: ServerCtx): Promise<void> => {
		const { runs, status } = book.value.value;
		const done = runs.filter(isEnded);
		const old = done.filter(({ session }) => session !== null).slice(SESSIONS_KEPT);

		for (const { run, session } of old) {
			try {
				await asPerson(runtime.value, status.as, async (mine) => archive(session, mine), ctx);
			} catch (error) {
				reportError(`routines: archiving the session of run ${run}`, error, ctx);
			}
		}

		const unused = done.filter((run) => run.copy?.left === false && (run.session === null || old.includes(run)));

		for (const { run, copy } of unused) {
			if (copy !== null) {
				const { removed, branch } = await dropCopy(
					copy,
					{ workspace, person: status.as.person },
					machines.value,
					ctx,
				).catch((error: unknown) => {
					reportError(`routines: removing the copy of run ${run}`, error, ctx);

					return { removed: false, branch: copy.branch };
				});

				await writeRun(run, (now) => ({ ...now, branch, copy: removed ? null : { ...copy, left: true } }), ctx);
			}
		}

		for (const { run } of old) {
			await writeRun(run, (now) => ({ ...now, session: null }), ctx);
		}
	};

	const archive = async (session: SessionId | null, ctx: ServerCtx): Promise<void> => {
		if (session !== null) {
			const move = withTicks(await ctx.get(Workspace, { workspace }), "move");
			await move?.archiveWorkspace({ workspace: session, archived: true }, ctx);
		}
	};

	/** Lets the conditions and everyone else hear of the runs that ended. One who can't be reached any more doesn't hold up the others. */
	const tellEnded = async (ctx: ServerCtx): Promise<void> => {
		const { runs, status } = book.value.value;

		for (const run of runs.filter((each) => isEnded(each) && !each.told).reverse()) {
			try {
				await settled(run, ctx);
				const { name } = (await ctx.get(Workspace, { workspace })).info.value;
				await tellOf({ run, routine: { workspace, name, as: status.as }, setup: setup.value.value }, ctx);
			} catch (error) {
				reportError(`routines: telling of run ${run.run}`, error, ctx);
			}

			await writeRun(run.run, (now) => ({ ...now, told: true, report: "" }), ctx);
		}
	};

	/** What lists show of it, written when it changed. */
	const tell = async (ctx: ServerCtx): Promise<void> => {
		const { status, runs, told } = book.value.value;
		const summary = summaryOf(thing, status, runs);
		const text = JSON.stringify(summary);

		if (text === told) {
			return;
		}

		const attention = ATTENTION[summary.state];
		const things = await ctx.get(Things, {});
		await setRowFacts(things, Routine, { row: workspace, attention, summary }, ctx);
		await write(() => ({ told: text }), ctx);
	};

	return {
		status: () => self.derive([book.value], ([{ status }]) => status),
		runs: () => self.derive([book.value], ([{ runs }]) => runs),
		setup: () => setup.value,
		notes: () => notes.value,
		setSetup: async (next: Setup, ctx: ServerCtx) => {
			await setup.update(() => next, ctx);

			return act(() => ({}), ctx);
		},
		turn: async ({ on }: { on: boolean }, ctx: ServerCtx) => {
			const who = await me(ctx);
			const request = book.value.value.status.paused?.request;

			await act(
				({ status, looked, runs }) => ({
					status: { ...status, on, paused: null, next: 0 },
					looked: on && !status.on ? Date.now() : looked,
					runs: on ? runs : runs.filter(({ state, trigger }) => state !== "waiting" || trigger === null),
				}),
				ctx,
			);

			await settle(request, on ? "again" : "off", who, ctx);

			return null;
		},
		takeOver: async (_args: object, ctx: ServerCtx) => {
			const who = await me(ctx);
			const paused = book.value.value.status.paused;
			await act((now) => resumed(now, who, paused?.why === "person" ? "person" : null), ctx);
			await settle(paused?.request, "again", who, ctx);

			return null;
		},
		remember: async ({ notes: next }: { notes: string }, ctx: ServerCtx) => {
			if (caller.kind === "agent") {
				ownRun();
			}

			if (!setup.value.value.memory) {
				throw invalid("args", "This routine keeps no memory.");
			}

			return notes.update(() => next, ctx);
		},
		runNow: async (
			{ trying, values = [] }: { trying?: boolean | undefined; values?: Values | undefined },
			ctx: ServerCtx,
		) => {
			const { name } = await me(ctx);
			mayStart(values);

			return act(
				({ runs }) => ({
					runs: withAsked(runs, `${name} ${trying === true ? "tried it once" : "pressed Run now"}`, values),
				}),
				ctx,
			);
		},
		called: async (
			{ session, name, values }: { session: SessionId; name: string; values: Values },
			ctx: ServerCtx,
		) => {
			if (caller.kind !== "server") {
				throw forbidden("Agents ask for a run at Pi's desk.");
			}

			if (!setup.value.value.callable || !book.value.value.status.on) {
				throw invalid("args", "Agents may start it only while it is on and says so.");
			}

			mayStart(values);

			return act(({ runs }) => ({ runs: withAsked(runs, `An agent in ${name} asked`, values, session) }), ctx);
		},
		halt: async ({ run: id }: { run: string }, ctx: ServerCtx) => {
			const { name } = await me(ctx);
			const run = book.value.value.runs.find((each) => each.run === id);
			const work = book.value.value.status.does[0];

			if (run === undefined || isEnded(run)) {
				return null;
			}

			await act(
				({ runs }) => ({ runs: changed(runs, id, (now) => ended(now, "stopped", `Stopped by ${name}`)) }),
				ctx,
			);

			if (isOpen(run) && work !== undefined) {
				await asServer(async (root) => (await workOf(work.thing, root)).halt({ run: id }, root), ctx);
			}

			return null;
		},
		finish: async (
			{
				result,
				note,
				report = "",
			}: { result: Exclude<Run["said"], null>; note: string; report?: string | undefined },
			ctx: ServerCtx,
		) => {
			const { run } = ownRun();
			await writeRun(run, (now) => ({ ...now, said: result, note, report }), ctx);

			return null;
		},
		step: async (_args: object, given: ServerCtx) => {
			if (caller.kind !== "server") {
				throw forbidden("Only the plugin's own clock does this.");
			}

			return asServer(async (ctx) => {
				await look(ctx);

				for (const run of book.value.value.runs.filter(({ state }) => state === "running" || state === "asks")) {
					await follow(run, ctx);
				}

				// What a run was told is dealt with before the next one is asked for.
				await tellEnded(ctx);

				for (const run of nextRuns(book.value.value.runs, setup.value.value.atOnce ?? 1)) {
					if (book.value.value.status.paused === null) {
						await begin(run, ctx);
					}
				}

				await askAbout(ctx);
				await tellEnded(ctx);
				await tidy(ctx);
				await closeRooms(ctx);
				await tell(ctx);
				const { runs, status } = book.value.value;
				const open = runs.some(isOpen);

				if (open || (status.paused === null && runs.some((run) => !isEnded(run)))) {
					return Date.now() + FOLLOW_MS;
				}

				if (runs.some(({ room }) => room !== null)) {
					return Date.now() + CLOSE_AGAIN_MS;
				}

				return status.paused === null ? status.next : Date.now() + PAUSED_MS;
			}, given);
		},
	};
}

/** `book` on again: as `who` when the one it ran as is gone, with a new run after failures. */
function resumed({ status, runs }: Book, who: Who, why: PausedWhy | null): Partial<Book> {
	return {
		status: { ...status, on: true, paused: null, as: why === "failures" ? status.as : who },
		looked: Date.now(),
		runs: why === "failures" ? withAsked(runs, `${who.name} said to try again`) : runs,
	};
}

const ATTENTION: Record<RoutineSummary["state"], "failed" | "needs-you" | "none" | "working"> = {
	none: "none",
	waiting: "working",
	running: "working",
	asks: "needs-you",
	done: "none",
	nothing: "none",
	failed: "failed",
	stopped: "none",
	paused: "needs-you",
};

function summaryOf(rules: ThingId, status: Status, runs: readonly Run[]): RoutineSummary {
	const run = runs.find(({ state }) => state === "asks") ?? runs.find(isOpen) ?? runs[0];
	const state = run?.state === "starting" ? "running" : (run?.state ?? "none");

	return {
		rules,
		on: status.on,
		when: status.starts.map(({ label }) => label).join(", "),
		next: status.next,
		state: status.paused === null ? state : "paused",
		note: status.paused === null ? (run?.note ?? "") : status.paused.why,
		at: run === undefined ? 0 : run.endedAt || run.startedAt,
		person: status.as.person,
		name: status.as.name,
	};
}

const words = (error: unknown): string => (error instanceof Error ? error.message : String(error));
