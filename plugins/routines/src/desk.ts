// Pi's desk for routines on the server: makes and changes them, always with the rights of the person who says so, and
// lists them to agents.
import {
	allow,
	arr,
	constant,
	deny,
	type FacetHost,
	forbidden,
	idOf,
	invalid,
	obj,
	type PiRoamPrincipal,
	type RequestId,
	SelectionList,
	type SessionId,
	str,
	type ThingId,
	ThingsList,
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
	Desk,
	type Draft,
	type DraftAnswer,
	type Listed,
	Making,
	Routine,
	Rules,
	Schedule,
	type Setup,
	type Who,
} from "../contract.ts";
import { routinesPlugin } from "../plugin.ts";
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
	const { place, name, when, zone, prompt, rounds } = draft;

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

	return workspace;
}

/** Changes the routine as the person whose context `ctx` is. */
async function edited(
	routine: WorkspaceId,
	{ name, when, zone, prompt, rounds, ...draft }: Draft,
	runtime: ServerRuntime,
	who: Who,
	ctx: ServerCtx,
): Promise<void> {
	const own = await ctx.get(Workspace, { workspace: routine });
	const rules = await rulesOf(routine, ctx);
	const agent = await agentOf(routine, ctx);
	const schedule = await scheduleOf(routine, ctx);

	if (when !== undefined) {
		checked({ when, zone });
	}

	await rules.setSetup(setupOf({ name, when, zone, prompt, rounds, ...draft }), ctx);
	const by = { kind: "person", person: who.person } as const;
	const root = async (work: (root: ServerCtx) => Promise<unknown>): Promise<unknown> => runtime.host.root(work, ctx);

	await (agent === undefined
		? root(async (as) =>
				makeThing(
					await as.get(Things, {}),
					Agent,
					{ workspace: routine, name: "Agent", input: { prompt, rounds }, by },
					as,
				),
			)
		: agent.edit.setTask({ prompt, rounds }, ctx));

	if (own.info.value.name !== name) {
		await withTicks(own, "rename")?.setName({ name }, ctx);
	}

	if (when === undefined) {
		await (schedule === undefined ? undefined : withTicks(own, "move")?.removeThing({ thing: schedule.thing }, ctx));
	} else if (schedule === undefined) {
		await root(async (as) =>
			makeThing(
				await as.get(Things, {}),
				Schedule,
				{ workspace: routine, name: "Schedule", input: { when, zone }, by },
				as,
			),
		);
	} else {
		await schedule.edit.setTimes({ when, zone }, ctx);
	}
}

async function firstOf(kind: { readonly name: typeof Rules.name }, routine: WorkspaceId, ctx: ServerCtx) {
	const { list } = await ctx.get(ThingsList, { workspace: routine, kind: kind.name, from: "here" });

	return (await until(list, () => true, ctx)).rows[0];
}

/** The rules of `routine` as an Editor there holds them. */
async function rulesOf(routine: WorkspaceId, ctx: ServerCtx) {
	const row = await firstOf(Rules, routine, ctx);
	const thing = row === undefined ? undefined : idOf(Rules, row);
	const held = thing === undefined ? undefined : await ctx.get(Rules.contract, { workspace: routine, thing });
	const rules = held === undefined ? undefined : withTicks(held, "edit");

	if (rules === undefined) {
		throw forbidden("Only an Editor changes a routine.");
	}

	return rules;
}

async function agentOf(routine: WorkspaceId, ctx: ServerCtx) {
	const row = await firstOf(Agent, routine, ctx);
	const thing = row === undefined ? undefined : idOf(Agent, row);

	const edit =
		thing === undefined ? undefined : withTicks(await ctx.get(Agent.contract, { workspace: routine, thing }), "edit");

	return thing === undefined || edit === undefined ? undefined : { thing: thing as ThingId, edit };
}

async function scheduleOf(routine: WorkspaceId, ctx: ServerCtx) {
	const row = await firstOf(Schedule, routine, ctx);
	const thing = row === undefined ? undefined : idOf(Schedule, row);

	const edit =
		thing === undefined
			? undefined
			: withTicks(await ctx.get(Schedule.contract, { workspace: routine, thing }), "edit");

	return thing === undefined || edit === undefined ? undefined : { thing: thing as ThingId, edit };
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
	const rules = await firstOf(Rules, routine, ctx);
	const agent = await firstOf(Agent, routine, ctx);
	const schedule = await firstOf(Schedule, routine, ctx);
	const rulesId = rules === undefined ? undefined : idOf(Rules, rules);
	const agentId = agent === undefined ? undefined : idOf(Agent, agent);
	const scheduleId = schedule === undefined ? undefined : idOf(Schedule, schedule);

	if (!info.present || info.private || rulesId === undefined || agentId === undefined) {
		return undefined;
	}

	const held = withTicks(await ctx.get(Rules.contract, { workspace: routine, thing: rulesId }), "read");
	const does = withTicks(await ctx.get(Agent.contract, { workspace: routine, thing: agentId }), "see");

	const starts =
		scheduleId === undefined
			? undefined
			: withTicks(await ctx.get(Schedule.contract, { workspace: routine, thing: scheduleId }), "see");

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
			...does.task.value,
			...held.setup.value,
			needs: "",
		},
	};
}
