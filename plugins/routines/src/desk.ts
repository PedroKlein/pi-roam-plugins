// Pi's desk for routines on the server: makes and changes them, always with the rights of the person who says so, and
// lists them to agents.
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
	type SessionId,
	str,
	until,
	Workspace,
	type WorkspaceId,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import {
	makeThing,
	makeWorkspace,
	RequestOutcomeOf,
	ServerRuntime,
	Things,
	thingServer,
} from "@earendil-works/pi-roam/v1/server";
import {
	Agent,
	AllRoutines,
	Check,
	Desk,
	type Draft,
	type DraftAnswer,
	type Listed,
	Making,
	RoamEvent,
	Routine,
	Rules,
	Schedule,
	type Setup,
	type Who,
} from "../contract.ts";
import { routinesPlugin } from "../plugin.ts";
import { type Part, thingOf } from "./parts.ts";
import { asPerson, mayMakeIn, type ServerCtx, whoIs } from "./people.ts";
import { localZone, nextAfter } from "./schedule.ts";
import { checked } from "./schedules.ts";

const TIMES = 3;
const HANDLED = 200;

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

			return {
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

					return runtime.value.host.root(async (root) => listedFor(caller.session, root), ctx);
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

const setupOf = ({ level, tools, bans, memory, minutes, dollars, failures }: Draft): Setup => ({
	level,
	tools,
	bans,
	memory,
	minutes,
	dollars,
	failures,
});

/** Makes the routine for `who`, off. */
async function made(draft: Draft, who: Who, ctx: ServerCtx): Promise<WorkspaceId> {
	const { place, name, when, zone, prompt, rounds, check, on } = draft;

	if (!(await mayMakeIn(place, who.person, ctx))) {
		throw forbidden("You may not make a routine there.");
	}

	if (when !== undefined && nextTimes({ when, zone }).length === 0) {
		throw invalid("args", "That time has passed.");
	}

	const things = await ctx.get(Things, {});
	const by = { kind: "person", person: who.person } as const;
	const input = { setup: setupOf(draft), on: false };
	const { workspace } = await makeWorkspace(things, Routine, { workspace: place, name, input, by }, ctx);
	await makeThing(things, Agent, { workspace, name: "Agent", input: { prompt, rounds }, by }, ctx);

	if (when !== undefined) {
		await makeThing(things, Schedule, { workspace, name: "Schedule", input: { when, zone }, by }, ctx);
	}

	if (on !== undefined) {
		await makeThing(things, RoamEvent, { workspace, name: "Event", input: on, by }, ctx);
	}

	if (check !== undefined) {
		await makeThing(things, Check, { workspace, name: "Check", input: check, by }, ctx);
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
	const { name, when, zone, prompt, rounds, check, on } = draft;
	const own = await ctx.get(Workspace, { workspace: routine });
	const rules = await rulesOf(routine, ctx);

	if (when !== undefined) {
		checked({ when, zone });
	}

	await rules.setSetup(setupOf(draft), ctx);

	if (own.info.value.name !== name) {
		await withTicks(own, "rename")?.setName({ name }, ctx);
	}

	/** Leaves the one thing of `kind` in the routine with `input`, and none without. */
	const fit = async <K extends Part, I extends JsonValue>(
		kind: K,
		input: I | undefined,
		change: (held: Reference<K["contract"]>, input: I) => Promise<unknown>,
	): Promise<void> => {
		const thing = await thingOf(kind, routine, ctx);

		if (input === undefined) {
			await (thing === undefined ? undefined : withTicks(own, "move")?.removeThing({ thing }, ctx));
		} else if (thing === undefined) {
			const by = { kind: "person", person: who.person } as const;
			const at = { workspace: routine, name: NAMES[kind.name] ?? "", input, by };

			await runtime.host.root(
				async (as) => makeThing(await as.get(Things, {}), kind as typeof Check, at as never, as),
				ctx,
			);
		} else {
			await change(await ctx.get(kind.contract as K["contract"], { workspace: routine, thing } as never), input);
		}
	};

	await fit(Agent, { prompt, rounds }, async (held, task) => withTicks(held, "edit")?.setTask(task, ctx));

	await fit(Schedule, when === undefined ? undefined : { when, zone }, async (held, times) =>
		withTicks(held, "edit")?.setTimes(times, ctx),
	);

	await fit(RoamEvent, on, async (held, happening) => withTicks(held, "edit")?.setHappening(happening, ctx));
	await fit(Check, check, async (held, checking) => withTicks(held, "edit")?.setChecking(checking, ctx));
}

const NAMES: Partial<Record<string, string>> = {
	[Agent.name]: "Agent",
	[Check.name]: "Check",
	[RoamEvent.name]: "Event",
	[Schedule.name]: "Schedule",
};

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

/** The routines in the place of `session` and below it, which its agents reach through that place. */
async function listedFor(session: SessionId, ctx: ServerCtx): Promise<Listed[]> {
	const { parent } = (await ctx.get(Workspace, { workspace: session })).info.value;

	if (parent === null) {
		return [];
	}

	const above = (await ctx.get(Workspace, { workspace: parent })).info.value;
	const place = above.kind === Routine.name ? (above.parent ?? parent) : parent;
	const { list } = await ctx.get(SelectionList, { screen: "agents", selection: AllRoutines.name, workspace: place });
	const { rows } = await until(list, () => true, ctx);

	const all = await Promise.all(
		rows.map(async ({ row, name, parent: at }) => listed(row as WorkspaceId, name, at, ctx)),
	);

	return all.filter((each) => each !== undefined);
}

async function listed(
	routine: WorkspaceId,
	name: string,
	place: WorkspaceId,
	ctx: ServerCtx,
): Promise<Listed | undefined> {
	const info = (await ctx.get(Workspace, { workspace: routine })).info.value;
	const rulesId = await thingOf(Rules, routine, ctx);
	const agentId = await thingOf(Agent, routine, ctx);
	const scheduleId = await thingOf(Schedule, routine, ctx);
	const checkId = await thingOf(Check, routine, ctx);
	const eventId = await thingOf(RoamEvent, routine, ctx);

	if (!info.present || info.private || rulesId === undefined || agentId === undefined) {
		return undefined;
	}

	const held = withTicks(await ctx.get(Rules.contract, { workspace: routine, thing: rulesId }), "read");
	const does = withTicks(await ctx.get(Agent.contract, { workspace: routine, thing: agentId }), "see");

	const starts =
		scheduleId === undefined
			? undefined
			: withTicks(await ctx.get(Schedule.contract, { workspace: routine, thing: scheduleId }), "see");

	const checks =
		checkId === undefined
			? undefined
			: withTicks(await ctx.get(Check.contract, { workspace: routine, thing: checkId }), "see");

	const event =
		eventId === undefined
			? undefined
			: withTicks(await ctx.get(RoamEvent.contract, { workspace: routine, thing: eventId }), "see");

	if (held === undefined || does === undefined) {
		return undefined;
	}

	const { on, starts: labels } = held.status.value;
	const [last] = held.runs.value;
	const times = starts?.times.value;

	return {
		routine,
		name,
		on,
		starts: labels.map(({ label }) => label).join(", "),
		last: last === undefined ? "not run yet" : [last.state, last.note].filter((text) => text !== "").join(": "),
		draft: {
			place,
			routine,
			name,
			...(times === undefined ? {} : { when: times.when }),
			zone: times?.zone ?? localZone(),
			...(event === undefined ? {} : { on: event.happening.value }),
			...(checks === undefined ? {} : { check: checks.checking.value }),
			...does.task.value,
			...held.setup.value,
			needs: "",
		},
	};
}
