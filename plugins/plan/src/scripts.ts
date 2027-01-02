// The tools a script runs a plan with: `run` gives a step, or a part of one, to a subagent, and `wait` holds the script
// until a person said Go on or Send back. Both go on after a restart: a call then finds what it did before.
import {
	agentKind,
	agentTool,
	bool,
	type Context,
	described,
	int,
	invalid,
	map,
	obj,
	opt,
	type RequestId,
	reportError,
	type Static,
	str,
	unknown,
} from "@earendil-works/pi-roam/v1";
import { conversationKey, ModelChoice, ToolsAllowlist } from "@earendil-works/pi-roam/v1/harness";
import {
	chord,
	RequestSettled,
	raiseAsAgents,
	type ToolExecutionApi,
	withRequestInvocation,
} from "@earendil-works/pi-roam/v1/worker";
import { answered, type CodeModeTool, defineTool, getThingWith } from "@earendil-works/pi-roam/v1/worker/harness";
import { PlaceInput } from "@earendil-works/pi-roam/v1/worker/sessions";
import {
	type Edited,
	PARTS_MAX,
	type PlanId,
	PlanKind,
	Review,
	type ReviewAnswer,
	type Step,
	StepId,
} from "../contract.ts";
import { followUp, withdraw } from "./asking.ts";
import { found } from "./edits.ts";
import { refuseEarly } from "./runs.ts";
import { AT_ONCE, Slots } from "./slots.ts";
import { heldBy, isClosed, isOpen, partsOf } from "./steps.ts";
import { freeName, type Outcome, type ScriptHost, spawned, stopSubagent } from "./subagents.ts";
import { cut, subjectOf, type Told, tellStep } from "./told.ts";
import { planOf, Which } from "./which.ts";

const PLAN_TOOLS = agentKind(PlanKind.name);
const NOTE_MAX = 200;
const CLEAN_UP_MS = 10_000;

/** A worker runs one session. */
const slots = new Slots();

const RunArgs = obj({
	step: StepId,
	part: opt(
		described(
			str({ min: 1, max: 120 }),
			"What it takes of the step, for people to read, such as a file's name. Omit for the whole step",
		),
	),
	of: opt(described(int({ min: 1, max: PARTS_MAX }), "How many parts there are, if they don't start together")),
	task: described(str({ min: 1 }), "All it needs to know: it sees nothing else of your work"),
	model: opt(ModelChoice),
	tools: opt(ToolsAllowlist),
	location: opt(PlaceInput),
	schema: opt(described(map(unknown()), "A JSON Schema of an object")),
	plan: Which,
});

const WaitArgs = obj({ step: StepId, show: described(str(), "What came out, and where to look"), plan: Which });

export function scriptTools(host: ScriptHost): readonly CodeModeTool[] {
	return [
		defineTool({
			name: "run",
			description:
				"For scripts: a subagent does a step, or one `part` of it. Answers what it said: `{ text }`, `{ result }` with " +
				"a `schema`, or `{ error }`. Start all parts of a step together in Promise.all: " +
				`${String(AT_ONCE)} work at once. Model, tools and location are yours when left out.`,
			scope: "main",
			replay: "safe",
			parameters: RunArgs,
			structuredOutputSchema: obj({ text: opt(str()), result: opt(unknown()), error: opt(str()) }),
			subject: subjectOf,
			execute: async (args, api, context) => run(host, args, api, context),
		}),
		defineTool({
			name: "wait",
			description:
				"For scripts: waits until a person looked at the work. `go: false` sends it back, with what to change in " +
				"`said`. They are promised another look, so wait in a loop: `let a = await wait({ step, show }); while (!a.go) " +
				"{ await run({ step: before, part, task: a.said }); a = await wait({ step, show }); }`.",
			scope: "main",
			replay: "safe",
			parameters: WaitArgs,
			structuredOutputSchema: obj({ go: bool(), said: str(), by: opt(str()) }),
			subject: subjectOf,
			execute: async (args, api, context) => wait(host, args, api, context),
		}),
	];
}

/** What a run settled before its subagent started. */
type Settled = Readonly<{ plan: PlanId; agent: string }>;

async function run(host: ScriptHost, args: Static<typeof RunArgs>, api: ToolExecutionApi, context: Context) {
	const { step: id, part = "", of, task, plan: asked, ...how } = args;
	const before = await api.memo<Settled>("run", context);

	const { plan, agent } =
		before ??
		(await api.memo<Settled>(
			"run",
			{
				plan: await chord(async (ctx) => planOf(asked, host, ctx), context),
				agent: await freeName(host, nameOf(id, part), context),
			},
			context,
		));

	const script = await scriptOf(api, context);

	const steps = await chord(async (ctx) => {
		const ref = await getThingWith(PlanKind, plan, "edit", ctx);

		if (found(ref.steps.value, id).status === "skipped") {
			return undefined;
		}

		const begin = {
			step: id,
			part,
			agent,
			call: api.callId,
			conversation: conversationKey(api.conversationId),
			...script,
			...(of === undefined ? {} : { of }),
		};

		return (await ref.begin(begin, ctx)).steps;
	}, context);

	if (steps === undefined) {
		return answered({ error: `A person skipped "${id}".` });
	}

	const step = found(steps, id);
	const others = partsOf(step).filter(({ call }) => call !== api.callId);

	if (others.every((each) => each.script !== script.script && !isOpen(each))) {
		await api.details({ told: tellStep(plan, id, steps) }, context);
	}

	const mark = async (status: "doing" | "done" | "stuck", note: string | undefined, at: Context): Promise<Edited> =>
		chord(async (ctx) => {
			const ref = await getThingWith(PlanKind, plan, "edit", ctx);

			return ref.part({ step: id, call: api.callId, status, ...(note === undefined ? {} : { note }) }, ctx);
		}, at);

	let placed = false;

	try {
		const had = await api.memo<boolean>("placed", context);
		await slots.take(had === true ? "once" : "turn", context.abortSignal);
		placed = true;
		await api.memo("placed", true, context);
		await mark("doing", undefined, context);
		const brief = briefOf(task, plan, step, part);
		// Its brief asks it to say how it goes, which takes the plan's tools.
		const tools = how.tools === undefined ? {} : { tools: [...new Set([...how.tools, PLAN_TOOLS])] };

		const spawn = { ...how, ...tools, name: agent, task: brief, once: true };
		const said = await spawned(host, spawn, had === true, api, context);

		// It may have said itself that it can't: that then stands, whatever it answered.
		const gaveUp = await chord(async (ctx) => {
			const ref = await getThingWith(PlanKind, plan, "read", ctx);
			const own = found(ref.steps.value, id).parts?.find(({ call }) => call === api.callId);

			return own?.status === "stuck" ? (own.note ?? "It got stuck.") : undefined;
		}, context);

		const error = said.error ?? gaveUp;

		const edited = await mark(
			error === undefined ? "done" : "stuck",
			cut(error ?? firstLine(said), NOTE_MAX),
			context,
		);

		await followUp(plan, edited, api, context);

		return {
			...answered({ ...said, ...(error === undefined ? {} : { error }) }),
			...(found(edited.steps, id).status === "doing" ? {} : { details: { told: tellStep(plan, id, edited.steps) } }),
		};
	} catch (error) {
		const clean = pastTheEnd(context);

		if (await stoppedByPerson(host, api, clean)) {
			await mark("stuck", "Stopped", clean);

			// Not awaited: a Stop of the subagent waits for its caller's, which waits for this call.
			void stopSubagent(host, agent, clean).catch((reason: unknown) => {
				reportError("plan: a stopped script's subagent wasn't stopped", reason, clean);
			});
		}

		throw error;
	} finally {
		if (placed) {
			slots.leave();
		}
	}
}

/** The run of `api`'s script, and its code while the script still runs. */
async function scriptOf(api: ToolExecutionApi, context: Context): Promise<{ script: string; source?: string }> {
	const { input } = (await api.getTask(api.taskId, context)) ?? {};
	const { parent, parentCallId } = (input ?? {}) as { parent?: typeof api.taskId; parentCallId?: string };

	if (parent === undefined || parentCallId === undefined) {
		return { script: api.callId };
	}

	const checkpoint = (
		(await api.getTask(parent, context))?.state as { checkpoint?: { arguments?: { code?: unknown } } }
	).checkpoint;

	const code = checkpoint?.arguments?.code;

	return { script: parentCallId, ...(typeof code === "string" ? { source: code } : {}) };
}

function nameOf(step: string, part: string): string {
	const words = part
		.toLowerCase()
		.replace(/[^\p{L}\p{N}]+/gu, "-")
		.replace(/^-|-$/g, "");

	return words === "" ? step : `${step}-${words}`;
}

/** `context` for what an aborted call still has to do. */
function pastTheEnd(context: Context): Context {
	return {
		abortSignal: AbortSignal.timeout(CLEAN_UP_MS),
		telemetry: context.telemetry,
		value: (key) => context.value(key),
	};
}

/** Whether the call ends because its script was stopped, rather than with the worker, after which it goes on. */
async function stoppedByPerson({ harness }: ScriptHost, api: ToolExecutionApi, context: Context): Promise<boolean> {
	const open = harness();

	if (open === undefined || open.closing) {
		return false;
	}

	const task = await open.durable.getTask(api.taskId, context);

	return task?.abortRequested === true && task.abortReason === undefined;
}

function briefOf(task: string, plan: PlanId, step: Step, part: string): string {
	const report = JSON.stringify({ plan, step: step.id, part, status: "doing", note: "…" });

	return [
		task,
		"---",
		`This is ${part === "" ? "" : `the part "${part}" of `}the step "${step.title}" of a plan people watch.`,
		...(step.detail === undefined ? [] : [step.detail]),
		...(step.doneWhen === undefined ? [] : [`Done when: ${step.doneWhen}`]),
		...step.comments.map(({ text, by }) => `${by?.name ?? "A person"} wrote on it: ${text}`),
		`As you work, say in a few words what you are at: await tools.${agentTool(PlanKind.name, "step")}(${report}). ` +
			"When you can't do it, call that with status stuck and the reason as note. " +
			"Don't mark it done: your last message is your answer and ends it. Start it with one line on what came out.",
	].join("\n\n");
}

function firstLine({ text }: Outcome): string {
	const line = (text ?? "").split("\n").find((each) => each.trim() !== "");

	return (line ?? "").replace(/^[#>*\s-]+|\*\*/g, "").trim();
}

type Asked = Readonly<{ plan: PlanId; request: RequestId }>;

async function wait(host: ScriptHost, args: Static<typeof WaitArgs>, api: ToolExecutionApi, context: Context) {
	const { step: id, show } = args;
	const asked = await api.memo<Asked>("wait", context);
	const settled = asked === undefined ? undefined : await api.readSignal(RequestSettled, asked.request, context);

	if (asked !== undefined && settled?.kind === "value") {
		const { status, result } = settled.value;

		return conclude(asked, id, status, result as ReviewAnswer | undefined, api, context);
	}

	const plan = asked?.plan ?? (await chord(async (ctx) => planOf(args.plan, host, ctx), context));

	const { step, next } = await chord(async (ctx) => {
		const { steps } = await getThingWith(PlanKind, plan, "edit", ctx);
		const at = found(steps.value, id);

		if (!isClosed(at)) {
			refuseEarly(at, steps.value);
		}

		return { step: at, next: heldBy(at, steps.value).map(({ title }) => title) };
	}, context);

	if (isClosed(step)) {
		return answered({ go: true, said: step.note ?? "" });
	}

	const { request } = await raiseAsAgents(
		Review,
		{
			input: { title: step.title, about: cut(show, 2000), next },
			why: "",
			...(step.who === undefined ? {} : { to: [step.who.person] }),
		},
		withRequestInvocation({ taskId: api.taskId, conversationId: api.conversationId, callId: api.callId }, context),
	);

	if (asked === undefined) {
		try {
			const { withdraw: before } = await chord(
				async (ctx) => (await getThingWith(PlanKind, plan, "edit", ctx)).review({ step: id, request }, ctx),
				context,
			);

			await withdraw(before, context);
		} catch (error) {
			await withdraw([request], context);
			throw error;
		}

		await api.memo<Asked>("wait", { plan, request }, context);
	}

	return { kind: "sleep" as const, signals: [RequestSettled.key(request)] };
}

async function conclude(
	{ plan, request }: Asked,
	id: string,
	status: string,
	answer: ReviewAnswer | undefined,
	api: ToolExecutionApi,
	context: Context,
) {
	const text = answer?.said ?? "";

	const edited = await chord(async (ctx): Promise<Edited> => {
		const ref = await getThingWith(PlanKind, plan, "edit", ctx);
		const step = found(ref.steps.value, id);

		if (isClosed(step)) {
			return { steps: [...ref.steps.value], withdraw: [] };
		}

		if (status === "closed") {
			throw invalid("args", `The question of "${id}" was taken back, so nobody can answer it.`);
		}

		return answer?.go === true
			? ref.mark({ step: id, status: "done", ...(text === "" ? {} : { note: text }) }, ctx)
			: ref.sendBack({ step: id, request, text }, ctx);
	}, context);

	await followUp(plan, edited, api, context);
	const step = found(edited.steps, id);
	const go = isClosed(step);
	const by = go ? step.doneBy : step.sentBack?.by;

	const told: Told = go
		? tellStep(plan, id, edited.steps)
		: { kind: "sentBack", plan, title: step.title, said: cut(text, 400), ...(by === undefined ? {} : { by }) };

	return {
		...answered({
			go,
			said: go && text === "" ? (step.note ?? "") : text,
			...(by === undefined ? {} : { by: by.name }),
		}),
		details: { told },
	};
}
