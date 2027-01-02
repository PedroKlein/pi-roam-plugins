// Pi's desk for routines on the server: makes and changes them, always with the rights of the person who says so, and
// lists them to agents.
import { isDeepStrictEqual } from "node:util";
import {
	allow,
	arr,
	constant,
	deny,
	type FacetHost,
	forbidden,
	invalid,
	type JsonValue,
	obj,
	type PiRoamPrincipal,
	type Reference,
	type RequestId,
	SelectionList,
	type SelectionRow,
	type SessionId,
	str,
	until,
	Workspace,
	type WorkspaceId,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import { Machines, ThisDevice } from "@earendil-works/pi-roam/v1/environments";
import {
	makeThing,
	makeWorkspace,
	OneThing,
	RequestOutcomeOf,
	ServerRuntime,
	Things,
	thingServer,
} from "@earendil-works/pi-roam/v1/server";
import { placedLocation } from "@earendil-works/pi-roam/v1/server/environments";
import { RoutineTemplates } from "../contract.server.ts";
import {
	Agent,
	AllRoutines,
	type Callable,
	Check,
	CommandLine,
	Desk,
	type Draft,
	type DraftAnswer,
	type Listed,
	Making,
	RoamEvent,
	Routine,
	Rules,
	type Run,
	Schedule,
	type Setup,
	Steps,
	type Template,
	Watch,
	type Who,
} from "../contract.ts";
import { routinesPlugin } from "../plugin.ts";
import { clashes } from "./at-once.ts";
import { blanksProblem, valuesProblem } from "./blanks.ts";
import { inSandbox } from "./machine.ts";
import { type Part, thingOf, thingsOf } from "./parts.ts";
import { asPerson, mayMakeIn, type ServerCtx, whoIs } from "./people.ts";
import { isEnded } from "./runs.ts";
import { localZone, nextAfter } from "./schedule.ts";
import { checked } from "./schedules.ts";
import { Shelf } from "./shelf.ts";
import { isHappening, isTime, isWatched } from "./start-kinds.ts";
import { maySpeakIn } from "./telling.ts";
import { SHIPPED } from "./templates.ts";
import { stepsProblem } from "./walk.ts";

const TIMES = 3;
const HANDLED = 200;
const KEPT_MAX = 100;

/** The accepted drafts that are made: a task that asks again after a crash gets the same routine. */
const HandledValue = routinesPlugin.thingValue(Desk, "handled", {
	version: 1,
	schema: arr(obj({ request: str<RequestId>(), routine: str<WorkspaceId>() })),
	empty: [],
});

/** Serves the desk, and what pages make routines with. */
export function serveDesk(host: FacetHost<PiRoamPrincipal>): void {
	host.serve(
		Making,
		(_params, _principal, { person }, self) => {
			const runtime = self.registry(ServerRuntime);
			const shelf = self.get(Shelf, {});
			const brought = self.registry(RoutineTemplates);

			return {
				kept: self.derive([self.liveQuery(shelf.kept.of, { person }, { first: KEPT_MAX })], ([{ rows }]) => [
					...rows,
				]),
				brought: self.derive([brought], ([templates]) => [...templates]),
				keep: async (kept, ctx) => shelf.keep({ person, ...kept }, ctx),
				lend: async (loan, ctx) => shelf.lend({ person, ...loan }, ctx),
				drop: async ({ id }, ctx) => shelf.drop({ person, id }, ctx),
				save: async (answer, ctx) => saveAs(runtime.value, await whoIs(person, ctx), answer, ctx),
				times: async (times) => Promise.resolve(nextTimes(times)),
			};
		},
		{
			admit: (_params, principal) =>
				constant(
					principal.kind === "person"
						? allow({ person: principal.person })
						: deny("A person makes routines here."),
				),
		},
	);

	thingServer(host, Desk, {
		values: [HandledValue],
		implement: ({ thing, caller, self }) => {
			const handled = HandledValue.at(self, thing);
			const runtime = self.registry(ServerRuntime);
			const brought = self.registry(RoutineTemplates);
			const shelf = self.get(Shelf, {});

			/** Every template an agent may draft from, by an id that stays. */
			const offered = async (ctx: ServerCtx): Promise<ReadonlyMap<string, Template>> =>
				new Map([
					...(await shelf.lent({}, ctx)).map(({ id, template }) => [id, template] as const),
					...[...brought.value, ...SHIPPED].map((template) => [template.name, template] as const),
				]);

			return {
				times: async (times) => Promise.resolve(nextTimes(times)),
				accepted: async ({ request }, ctx) => {
					if (caller.kind !== "agent") {
						throw forbidden("Only the agents that drafted it ask.");
					}

					const outcome = (await ctx.get(RequestOutcomeOf, { request })).outcome.value;

					if (outcome.kind !== "resolved" || outcome.answers[0] === undefined) {
						return null;
					}

					const [{ person, answer }] = outcome.answers as [(typeof outcome.answers)[number]];
					const { how, draft } = answer as unknown as DraftAnswer;
					const who = await whoIs(person, ctx);
					const known = handled.value.value.find((each) => each.request === request);
					const routine = known?.routine ?? (await saveAs(runtime.value, who, { how, draft }, ctx));

					if (known === undefined) {
						await handled.update((all) => [...all, { request, routine }].slice(-HANDLED), ctx);
					}

					return { routine, by: who.name, how };
				},
				routines: async (_args, ctx) => {
					if (caller.kind !== "agent") {
						throw forbidden("This is the agents' list.");
					}

					return runtime.value.host.root(async (root) => {
						const near = await routinesNear(caller.session, root);
						const all = await Promise.all(near.map(async (row) => listed(row, root)));

						return all.filter((each) => each !== undefined);
					}, ctx);
				},
				callable: async (_args, ctx) =>
					caller.kind === "agent"
						? runtime.value.host.root(async (root) => callableFor(caller.session, root), ctx)
						: [],
				templates: async (_args, ctx) =>
					[...(await offered(ctx))].map(([id, { name, about, blanks }]) => ({ id, name, about, blanks })),
				template: async ({ id }, ctx) => {
					const template = (await offered(ctx)).get(id);

					if (template === undefined) {
						throw invalid("args", "There is no such template. The list of templates has their ids.");
					}

					return template;
				},
				folder: async ({ machine, folder }, ctx) => {
					if (caller.kind !== "agent") {
						throw forbidden("A person picks the folder on the card.");
					}

					const { machines } = await ctx.get(Machines, { workspace: caller.session });
					const { rows } = await until(machines, () => true, ctx);
					const device = (await ctx.get(OneThing, { kind: ThisDevice.name })).thing.value;
					const usable = rows.filter(({ access }) => access === "use");

					const found = usable.find((row) =>
						machine === undefined ? row.machine === device : [row.machine, row.name].includes(machine),
					);

					if (found === undefined) {
						const names = usable.map(({ name }) => name).join(", ");
						throw invalid("args", `You can work on no such machine. Those here: ${names || "none"}.`);
					}

					return placedLocation(caller.session, { machine: found.machine, folder }, ctx);
				},
				run: async ({ routine, values }, ctx) => {
					if (caller.kind !== "agent") {
						throw forbidden("A person starts a run on the routine's page.");
					}

					const { session } = caller;

					return runtime.value.host.root(async (root) => {
						const { name } = (await root.get(Workspace, { workspace: session })).info.value;

						// Otherwise two routines could start each other for ever.
						if (await isRun(session, root)) {
							throw forbidden("A run can't start another one. A routine can start when another one ends.");
						}

						const isNear = (await routinesNear(session, root)).some(({ row }) => row === routine);
						const rules = isNear ? await openRules(routine, root) : undefined;

						if (rules === undefined) {
							throw invalid("args", "There is no such routine here.");
						}

						await withTicks(rules, "serve")?.called({ session, name, values }, root);

						return null;
					}, ctx);
				},
			};
		},
	});
}

function nextTimes(times: Parameters<typeof checked>[0]): number[] {
	const { when, zone } = checked(times);
	const next: number[] = [];

	for (let at = nextAfter(when, zone, Date.now()); at !== undefined && next.length < TIMES; ) {
		next.push(at);
		at = nextAfter(when, zone, at);
	}

	return next;
}

async function saveAs(
	runtime: ServerRuntime,
	who: Who,
	{ how, draft }: DraftAnswer,
	ctx: ServerCtx,
): Promise<WorkspaceId> {
	await fits(draft, how, runtime, who, ctx);
	const routine = draft.routine ?? (await runtime.host.root(async (root) => made(draft, who, root), ctx));

	await asPerson(
		runtime,
		who,
		async (mine) => {
			const rules = await rulesOf(routine, mine);

			if (draft.routine !== undefined) {
				await edited(routine, draft, runtime, who, mine);
			}

			if (how === "on") {
				await rules.turn({ on: true }, mine);
			} else if (how === "once") {
				await rules.runNow({ trying: true }, mine);
			}
		},
		ctx,
	);

	return routine;
}

/** Refuses a draft that couldn't work. */
async function fits(
	draft: Draft,
	how: DraftAnswer["how"],
	runtime: ServerRuntime,
	who: Who,
	ctx: ServerCtx,
): Promise<void> {
	const { place, at, prompt, command, steps, check, blanks, starts, tells, routine } = draft;
	const runs = how === "once" || (how === "on" && starts.length > 0);

	const problem =
		(steps === undefined ? undefined : stepsProblem(steps)) ??
		(steps === undefined && command === undefined && prompt.trim() === ""
			? "It has nothing to do yet."
			: undefined) ??
		blanksProblem(blanks) ??
		(runs ? valuesProblem(blanks, []) : undefined) ??
		(clashes(draft) ? "Several runs that change files at the same time need `apart`." : undefined);

	if (problem !== undefined) {
		throw invalid("args", problem);
	}

	const outside = [
		...(command === undefined ? [] : ["a command"]),
		...(steps === undefined ? [] : ["several steps"]),
		...(check === undefined ? [] : ["a check"]),
		...(starts.some(({ kind }) => kind === "lines") ? ["a start from what a command prints"] : []),
	];

	if (
		outside.length > 0 &&
		(await runtime.host.root(async (root) => inSandbox({ workspace: place, at }, root), ctx))
	) {
		throw invalid("args", `This can't run in a sandbox: ${outside.join(", ")}. Choose another folder.`);
	}

	const session = tells.to.kind === "session" && routine === undefined ? tells.to.session : undefined;

	// Asked again whenever it tells the session; a routine that is changed may run as somebody else.
	if (
		session !== undefined &&
		!(await runtime.host.root(async (root) => maySpeakIn(session, who.person, root), ctx))
	) {
		throw forbidden("You may not write to the session it would tell.");
	}
}

const setupOf = ({
	level,
	tools,
	bans,
	memory,
	minutes,
	dollars,
	failures,
	blanks,
	tells,
	callable,
	needs,
	atOnce,
	apart,
	at,
}: Draft): Setup => ({
	level,
	tools,
	bans,
	memory,
	minutes,
	dollars,
	failures,
	blanks,
	tells,
	callable,
	needs,
	...(atOnce === undefined ? {} : { atOnce }),
	...(apart === undefined ? {} : { apart }),
	...(at === undefined ? {} : { at }),
});

interface Input<K extends Part> {
	readonly kind: K;
	readonly name: string;
	readonly inputs: readonly JsonValue[];
	/** Gives what a thing of `kind` in the routine holds its input at that place, unless it does already. */
	readonly change: (held: Reference<K["contract"]>, input: never, ctx: ServerCtx) => Promise<unknown>;
}

const input = <K extends Part, I extends JsonValue>(
	kind: K,
	name: string,
	inputs: readonly I[],
	change: (held: Reference<K["contract"]>, input: I, ctx: ServerCtx) => Promise<unknown>,
): Input<Part> => ({ kind, name, inputs, change }) as unknown as Input<Part>;

/** The things a draft asks for beside the rules. */
function partsOf({ starts, zone, prompt, rounds, model, command, steps, check }: Draft): readonly Input<Part>[] {
	const times = starts.filter(isTime).map((when) => ({ when, zone }));
	const events = starts.filter(isHappening);
	const watches = starts.filter(isWatched);
	const task = { prompt, rounds, ...(model === undefined ? {} : { model }) };

	return [
		input(Agent, "Agent", command === undefined && steps === undefined ? [task] : [], async (held, next, ctx) =>
			withTicks(held, "edit")?.setTask(next, ctx),
		),
		input(
			CommandLine,
			"Command",
			command === undefined || steps !== undefined ? [] : [{ command }],
			async (held, next, ctx) => withTicks(held, "edit")?.setCommand(next, ctx),
		),
		input(Steps, "Steps", steps === undefined ? [] : [{ steps }], async (held, next, ctx) =>
			withTicks(held, "edit")?.setSteps(next, ctx),
		),
		input(Schedule, "Schedule", times, async (held, next, ctx) => withTicks(held, "edit")?.setTimes(next, ctx)),
		input(RoamEvent, "Event", events, async (held, next, ctx) => {
			const edit = withTicks(held, "edit");

			// Setting it again would lose what it has seen.
			return isDeepStrictEqual(edit?.happening.value, next) ? undefined : edit?.setHappening(next, ctx);
		}),
		input(Watch, "Watch", watches, async (held, next, ctx) => {
			const edit = withTicks(held, "edit");

			// Setting it again would lose what it has seen.
			return isDeepStrictEqual(edit?.watched.value, next) ? undefined : edit?.setWatched(next, ctx);
		}),
		input(Check, "Check", check === undefined ? [] : [check], async (held, next, ctx) =>
			withTicks(held, "edit")?.setChecking(next, ctx),
		),
	];
}

/** Makes the routine for `who`, off. */
async function made(draft: Draft, who: Who, ctx: ServerCtx): Promise<WorkspaceId> {
	const { place, name, starts, zone } = draft;

	if (!(await mayMakeIn(place, who.person, ctx))) {
		throw forbidden("You may not make a routine there.");
	}

	if (starts.some((start) => isTime(start) && nextTimes({ when: start, zone }).length === 0)) {
		throw invalid("args", "That time has passed.");
	}

	const things = await ctx.get(Things, {});
	const by = { kind: "person", person: who.person } as const;
	const setup = { setup: setupOf(draft), on: false };
	const { workspace } = await makeWorkspace(things, Routine, { workspace: place, name, input: setup, by }, ctx);

	for (const part of partsOf(draft)) {
		for (const each of part.inputs) {
			await makeThing(
				things,
				part.kind as typeof Check,
				{ workspace, name: part.name, input: each as never, by },
				ctx,
			);
		}
	}

	return workspace;
}

/** Changes the routine as the person whose context `ctx` is. */
async function edited(
	routine: WorkspaceId,
	draft: Draft,
	runtime: ServerRuntime,
	who: Who,
	ctx: ServerCtx,
): Promise<void> {
	const { name, starts, zone } = draft;
	const own = await ctx.get(Workspace, { workspace: routine });
	const rules = await rulesOf(routine, ctx);

	for (const when of starts.filter(isTime)) {
		checked({ when, zone });
	}

	await rules.setSetup(setupOf(draft), ctx);

	if (own.info.value.name !== name) {
		await withTicks(own, "rename")?.setName({ name }, ctx);
	}

	const by = { kind: "person", person: who.person } as const;

	for (const part of partsOf(draft)) {
		const things = await thingsOf(part.kind, routine, ctx);

		for (const thing of things.slice(part.inputs.length)) {
			await withTicks(own, "move")?.removeThing({ thing }, ctx);
		}

		for (const [index, each] of part.inputs.entries()) {
			const thing = things[index];

			if (thing === undefined) {
				const at = { workspace: routine, name: part.name, input: each as never, by };

				await runtime.host.root(
					async (as) => makeThing(await as.get(Things, {}), part.kind as typeof Check, at, as),
					ctx,
				);
			} else {
				const held = await ctx.get(part.kind.contract, { workspace: routine, thing });
				await part.change(held, each as never, ctx);
			}
		}
	}
}

/** The rules of `routine` as an Editor there holds them. */
async function rulesOf(routine: WorkspaceId, ctx: ServerCtx) {
	const thing = await thingOf(Rules, routine, ctx);
	const held = thing === undefined ? undefined : await ctx.get(Rules.contract, { workspace: routine, thing });
	const rules = held === undefined ? undefined : withTicks(held, "edit");

	if (rules === undefined) {
		throw forbidden("Only an Editor changes a routine.");
	}

	return rules;
}

/** Whether `session` is a run of a routine. */
async function isRun(session: SessionId, ctx: ServerCtx): Promise<boolean> {
	const { parent } = (await ctx.get(Workspace, { workspace: session })).info.value;

	return parent !== null && (await ctx.get(Workspace, { workspace: parent })).info.value.kind === Routine.name;
}

/** The routines the agents of `session` may start now. Asked before every request to a model, so it reads only their rules. */
async function callableFor(session: SessionId, ctx: ServerCtx): Promise<Callable[]> {
	if (await isRun(session, ctx)) {
		return [];
	}

	const all = await Promise.all(
		(await routinesNear(session, ctx)).map(async ({ row: routine, name }) => {
			const held = await openRules(routine, ctx);
			const rules = held && withTicks(held, "read");

			return rules?.status.value.on === true && rules.setup.value.callable
				? { routine, name, asks: rules.setup.value.blanks.filter(({ ask }) => ask) }
				: undefined;
		}),
	);

	return all.filter((each) => each !== undefined);
}

/** The routines in the place of `session` and below it, which its agents reach through that place. */
async function routinesNear(session: SessionId, ctx: ServerCtx): Promise<readonly SelectionRow<WorkspaceId>[]> {
	const { parent } = (await ctx.get(Workspace, { workspace: session })).info.value;

	if (parent === null) {
		return [];
	}

	const above = (await ctx.get(Workspace, { workspace: parent })).info.value;
	const place = above.kind === Routine.name ? (above.parent ?? parent) : parent;
	const { list } = await ctx.get(SelectionList, { screen: "agents", selection: AllRoutines.name, workspace: place });

	return (await until(list, () => true, ctx)).rows as readonly SelectionRow<WorkspaceId>[];
}

/** The rules of `routine`, unless it is private. */
async function openRules(routine: WorkspaceId, ctx: ServerCtx): Promise<Reference<typeof Rules.contract> | undefined> {
	const info = (await ctx.get(Workspace, { workspace: routine })).info.value;
	const thing = info.present && !info.private ? await thingOf(Rules, routine, ctx) : undefined;

	return thing && ctx.get(Rules.contract, { workspace: routine, thing });
}

/** Agents that look again while a run goes on read that they needn't. */
const lastWords = (run: Run): string =>
	isEnded(run)
		? [run.state, run.note].filter((text) => text !== "").join(": ")
		: `${run.state} now. Whoever started it gets a message when it ends: don't look again, end your turn`;

async function listed(
	{ row: routine, name, parent: place }: SelectionRow<WorkspaceId>,
	ctx: ServerCtx,
): Promise<Listed | undefined> {
	/** What the things of `kind` in it hold, for those who may read. */
	const seen = async <K extends Part, T>(
		kind: K,
		read: (held: Reference<K["contract"]>) => T | undefined,
	): Promise<readonly T[]> => {
		const things = await thingsOf(kind, routine, ctx);

		const all = await Promise.all(
			things.map(async (thing) =>
				read(await ctx.get(kind.contract as K["contract"], { workspace: routine, thing } as never)),
			),
		);

		return all.filter((each) => each !== undefined);
	};

	const own = await openRules(routine, ctx);
	const rules = own && withTicks(own, "read");
	const [task] = await seen(Agent, (held) => withTicks(held, "see")?.task.value);
	const [command] = await seen(CommandLine, (held) => withTicks(held, "see")?.command.value);
	const [steps] = await seen(Steps, (held) => withTicks(held, "see")?.steps.value);
	const [check] = await seen(Check, (held) => withTicks(held, "see")?.checking.value);
	const times = await seen(Schedule, (held) => withTicks(held, "see")?.times.value);
	const events = await seen(RoamEvent, (held) => withTicks(held, "see")?.happening.value);
	const watches = await seen(Watch, (held) => withTicks(held, "see")?.watched.value);

	if (rules === undefined || (task ?? command ?? steps) === undefined) {
		return undefined;
	}

	const { on, starts: labels } = rules.status.value;
	const [last] = rules.runs.value;

	return {
		routine,
		name,
		on,
		starts: labels.map(({ label }) => label).join(", "),
		last: last === undefined ? "not run yet" : lastWords(last),
		draft: {
			place,
			routine,
			name,
			starts: [...times.map(({ when }) => when), ...events, ...watches],
			zone: times[0]?.zone ?? localZone(),
			...(check === undefined ? {} : { check }),
			...(task ?? { prompt: "", rounds: 1 }),
			...(command === undefined ? {} : { command }),
			...(steps === undefined ? {} : { steps }),
			...rules.setup.value,
		},
	};
}
