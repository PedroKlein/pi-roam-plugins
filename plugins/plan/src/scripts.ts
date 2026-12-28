// The tools a script runs a plan with: `run` gives a step, or a part of one, to a subagent, and `wait` holds the script
// until a person said Go on or Send back. Both go on after a restart: a call then finds what it did before.
import { setTimeout as pause } from "node:timers/promises";
import {
	agentKind,
	agentTool,
	bool,
	type Context,
	type Ctx,
	described,
	int,
	invalid,
	type JsonValue,
	map,
	obj,
	opt,
	type PiRoamPrincipal,
	type RequestId,
	reportError,
	str,
	unknown,
	until,
	type WorkspaceId,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import {
	type ConversationKey,
	conversationId,
	conversationKey,
	ModelChoice,
	ToolsAllowlist,
} from "@earendil-works/pi-roam/v1/harness";
import {
	chord,
	RequestSettled,
	raiseAsAgents,
	type ToolExecutionApi,
	withRequestInvocation,
} from "@earendil-works/pi-roam/v1/worker";
import {
	answered,
	type CodeModeTool,
	defineTool,
	getThingWith,
	type OpenHarness,
	type SessionObjects,
} from "@earendil-works/pi-roam/v1/worker/harness";
import { PlaceInput, stopConversation } from "@earendil-works/pi-roam/v1/worker/sessions";
import { type Edited, PlanId, PlanKind, Review, type ReviewAnswer, type Step, StepId } from "../contract.ts";
import { followUp, withdraw } from "./asking.ts";
import { found } from "./edits.ts";
import { refuseEarly } from "./runs.ts";
import { AT_ONCE, Slots } from "./slots.ts";
import { heldBy, isClosed, isFinished, partsOf } from "./steps.ts";
import { cut, subjectOf, Told } from "./told.ts";

const SPAWN = "pi__subagents__tools__spawn";
const ANSWER = "pi__subagents__tools__answer";
const SEND = "pi__subagents__tools__send";
const PLAN_TOOLS = agentKind(PlanKind.name);
const NOTE_MAX = 200;
const CLEAN_UP_MS = 10_000;
const STARTS = 3;
const LOOK_AGAIN_MS = 1000;
const LOOKS_AT_SILENCE = 30;

interface Outcome {
	readonly text?: string;
	readonly result?: JsonValue;
	readonly error?: string;
}

/** What the tools need of their session. */
export interface ScriptHost extends SessionObjects {
	readonly planOf: (plan: PlanId | undefined, ctx: Ctx<PiRoamPrincipal>) => Promise<PlanId>;
	readonly harness: () => OpenHarness | undefined;
}

const slotsBySession = new Map<WorkspaceId, Slots>();

const Which = opt(described(PlanId, "The plan's id. Omit for your session's own, its newest."));

export function scriptTools(host: ScriptHost): readonly CodeModeTool[] {
	return [
		defineTool({
			name: "run",
			description:
				"For scripts: a subagent does a step, or one `part` of it, and the plan shows how it goes. Answers what the " +
				"subagent said, `{ text }` or with a schema `{ result }`, or `{ error }` when it failed. " +
				`${String(AT_ONCE)} work at once, more wait their turn, so start all parts of a step together in Promise.all.`,
			scope: "main",
			replay: "safe",
			parameters: obj({
				step: StepId,
				part: opt(
					described(
						str({ min: 1, max: 120 }),
						"What this subagent takes of the step, as people should read it, such as a file's or a package's name. " +
							"Omit when one subagent does the whole step.",
					),
				),
				of: opt(
					described(int({ min: 1, max: 500 }), "How many parts the step has, when you don't start them together."),
				),
				task: described(
					str({ min: 1 }),
					"Everything the subagent needs to know. It sees nothing else of your work.",
				),
				model: opt(described(ModelChoice, "Its model; yours when left out.")),
				tools: opt(
					described(ToolsAllowlist, "Its tools, as subagents' spawn takes them; all of yours when left out."),
				),
				location: opt(described(PlaceInput, "The folder it works in; yours when left out.")),
				schema: opt(described(map(unknown()), "A JSON Schema of an object: it then answers with `result`.")),
				plan: Which,
			}),
			structuredOutputSchema: obj({
				text: opt(str()),
				result: opt(unknown()),
				error: opt(str()),
				told: opt(Told),
			}),
			subject: subjectOf,
			execute: async (args, api, context) => run(host, args as RunArgs, api, context),
		}),
		defineTool({
			name: "wait",
			description:
				"For scripts: waits until a person looked at the work and answers `{ go, said, by }`. `go: false` means they " +
				"sent it back, and the card promises them another round, so always wait in a loop: " +
				"`let answer = await wait({ step, show }); while (!answer.go) { await run({ step: before, part, task: " +
				"answer.said }); answer = await wait({ step, show }); }`.",
			scope: "main",
			replay: "safe",
			parameters: obj({
				step: StepId,
				show: described(str(), "What came out so far, for the person: what they should look at, and where."),
				plan: Which,
			}),
			structuredOutputSchema: obj({ go: bool(), said: str(), by: opt(str()), told: opt(Told) }),
			subject: subjectOf,
			execute: async (args, api, context) => wait(host, args, api, context),
		}),
	];
}

interface RunArgs {
	readonly step: string;
	readonly part?: string | undefined;
	readonly of?: number | undefined;
	readonly task: string;
	readonly plan?: PlanId | undefined;
	readonly tools?: readonly string[] | undefined;
	readonly schema?: Readonly<Record<string, JsonValue>> | undefined;
}

/** What a run settled before its subagent started. */
type Settled = Readonly<{ plan: PlanId; agent: string }>;

async function run(host: ScriptHost, args: RunArgs, api: ToolExecutionApi, context: Context) {
	const { step: id, part = "", of, task, plan: asked, ...how } = args;
	const session = host.here.info.value.workspace;
	const before = await api.memo<Settled>("run", context);

	const { plan, agent } =
		before ??
		(await api.memo<Settled>(
			"run",
			{
				plan: await chord(async (ctx) => host.planOf(asked, ctx), context),
				agent: await freeName(host, nameOf(id, part), context),
			},
			context,
		));

	const script = await scriptOf(api, context);

	const { opened, step } = await chord(async (ctx) => {
		const ref = await getThingWith(PlanKind, plan, "edit", ctx);

		if (found(ref.steps.value, id).status === "skipped") {
			return { opened: false, step: undefined };
		}

		const conversation = conversationKey(api.conversationId);

		const begin = {
			step: id,
			part,
			agent,
			call: api.callId,
			conversation,
			...script,
			...(of === undefined ? {} : { of }),
		};

		const now = found((await ref.begin(begin, ctx)).steps, id);
		const others = partsOf(now).filter(({ call }) => call !== api.callId);

		return { opened: others.every((each) => each.script !== script.script && each.endedAt !== undefined), step: now };
	}, context);

	if (step === undefined) {
		return answered({ error: `A person skipped "${id}".` });
	}

	if (opened) {
		await api.details({ told: tellStep(plan, step, "doing", true, false) }, context);
	}

	const mark = async (status: "doing" | "done" | "stuck", note: string | undefined, at: Context): Promise<Edited> =>
		chord(async (ctx) => {
			const ref = await getThingWith(PlanKind, plan, "edit", ctx);

			return ref.part({ step: id, call: api.callId, status, ...(note === undefined ? {} : { note }) }, ctx);
		}, at);

	const slots = slotsBySession.get(session) ?? new Slots();
	slotsBySession.set(session, slots);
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

		const first = await spawned(
			host,
			{ ...how, ...tools, name: agent, task: brief, once: true },
			had === true,
			api,
			context,
		);

		const said = had === true && failed(first) ? await wentOn(host, agent, api, context) : first;

		// It may have said itself that it can't: that then stands, whatever it answered.
		const gaveUp = await chord(async (ctx) => {
			const { steps } = await getThingWith(PlanKind, plan, "read", ctx);
			const own = found(steps.value, id).parts?.find(({ call }) => call === api.callId);

			return own?.status === "stuck" ? (own.note ?? "It got stuck.") : undefined;
		}, context);

		const error = said.error ?? gaveUp;

		const edited = await mark(
			error === undefined ? "done" : "stuck",
			cut(error ?? firstLine(said), NOTE_MAX),
			context,
		);

		await followUp(plan, edited, api, context);
		const now = found(edited.steps, id);
		const over = now.status !== "doing";

		return answered({
			...said,
			...(error === undefined ? {} : { error }),
			...(opened || over ? { told: tellStep(plan, now, now.status, true, isFinished(edited.steps)) } : {}),
		});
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

/** What the subagent of `args` came to; `again` when a restart may have cut its start or its wait off. */
async function spawned(
	host: ScriptHost,
	args: { name: string; task: string; once: true; schema?: Readonly<Record<string, JsonValue>> | undefined },
	again: boolean,
	api: ToolExecutionApi,
	context: Context,
): Promise<Outcome> {
	for (let start = 1; ; start += 1) {
		const key = `spawn-${String(start)}`;
		const { isError, structuredOutput, diagnostics } = await api.executeTool(SPAWN, args, context, { key });
		context.abortSignal?.throwIfAborted();

		if (!isError) {
			return structuredOutput as Outcome;
		}

		if (again && (await subagentsOf(host, context)).has(args.name)) {
			return answerAfterRestart(host, args.name, key, api, context);
		}

		if (!again || start === STARTS) {
			return { error: diagnostics.map(({ message }) => message).join("\n") };
		}
	}
}

function failed({ error }: Outcome): boolean {
	return error?.startsWith("Failed") === true;
}

/** A restart can fail the request a subagent was making; it knows its work, so it is told to go on, once. */
async function wentOn(host: ScriptHost, agent: string, api: ToolExecutionApi, context: Context): Promise<Outcome> {
	const args = { to: agent, message: "Pi Roam restarted while you worked. Go on where you were.", wait: true };
	const { isError, structuredOutput } = await api.executeTool(SEND, args, context, { key: "go-on" });
	context.abortSignal?.throwIfAborted();

	return isError ? answerAfterRestart(host, agent, "go-on", api, context) : (structuredOutput as Outcome);
}

/** A restart cuts off the call that waits for a subagent, not the subagent: this waits for it again. */
async function answerAfterRestart(
	host: ScriptHost,
	agent: string,
	after: string,
	api: ToolExecutionApi,
	context: Context,
): Promise<Outcome> {
	let silent = 0;

	for (let look = 1; ; look += 1) {
		const conversation = (await subagentsOf(host, context)).get(agent);

		if (conversation === undefined) {
			return { error: "A restart came before it started. Run it again." };
		}

		await (await api.conversation(conversationId(conversation), context))?.waitForIdle(context);
		const key = `${after}-answer-${String(look)}`;
		const { isError, structuredOutput } = await api.executeTool(ANSWER, { name: agent }, context, { key });
		context.abortSignal?.throwIfAborted();
		const said = structuredOutput as { state: string; text?: string; result?: JsonValue } | undefined;

		if (isError || said === undefined || said.state === "failed" || said.state === "stopped") {
			return { error: said?.text ?? "Its answer was lost in a restart." };
		}

		if (said.state === "idle" && said.text !== undefined) {
			return said.result === undefined ? { text: said.text } : { result: said.result };
		}

		// Idle without a word: its task is sent once the session is open again.
		silent = said.state === "idle" ? silent + 1 : 0;

		if (silent > LOOKS_AT_SILENCE) {
			return { error: "It ended without an answer." };
		}

		await pause(LOOK_AGAIN_MS, undefined, {
			...(context.abortSignal === undefined ? {} : { signal: context.abortSignal }),
		});
	}
}

/** The session's subagents by name; of a name used again, the newest that isn't archived. */
async function subagentsOf({ agent }: SessionObjects, context: Context): Promise<ReadonlyMap<string, ConversationKey>> {
	const read = withTicks(agent, "read");

	if (read === undefined) {
		return new Map();
	}

	const lists = await Promise.all(
		[read.archivedSubagents, read.subagents].map(async (list) => until(list, () => true, context)),
	);

	return new Map(lists.flatMap(({ rows }) => rows.toReversed().map((row) => [row.name, row.conversation] as const)));
}

async function freeName(host: ScriptHost, base: string, context: Context): Promise<string> {
	const taken = await subagentsOf(host, context);
	let name = base;

	for (let n = 2; taken.has(name); n += 1) {
		name = `${base}-${String(n)}`;
	}

	return name;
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

async function stopSubagent(host: ScriptHost, name: string, context: Context): Promise<void> {
	const open = host.harness();
	const conversation = (await subagentsOf(host, context)).get(name);

	if (open !== undefined && conversation !== undefined) {
		await stopConversation(open, conversation, context);
	}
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

function tellStep(plan: PlanId, { id, title }: Step, status: Step["status"], fresh: boolean, finished: boolean): Told {
	return { kind: "step", plan, step: id, title, status, fresh, finished };
}

interface WaitArgs {
	readonly step: string;
	readonly show: string;
	readonly plan?: PlanId | undefined;
}

type Asked = Readonly<{ plan: PlanId; request: RequestId }>;

async function wait(host: ScriptHost, args: WaitArgs, api: ToolExecutionApi, context: Context) {
	const { step: id, show } = args;
	const asked = await api.memo<Asked>("wait", context);
	const settled = asked === undefined ? undefined : await api.readSignal(RequestSettled, asked.request, context);

	if (asked !== undefined && settled?.kind === "value") {
		const { status, result } = settled.value;

		return conclude(asked, id, status, result as ReviewAnswer | undefined, api, context);
	}

	const plan = asked?.plan ?? (await chord(async (ctx) => host.planOf(args.plan, ctx), context));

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
		? tellStep(plan, step, step.status, true, isFinished(edited.steps))
		: { kind: "sentBack", plan, title: step.title, said: cut(text, 400), ...(by === undefined ? {} : { by }) };

	return answered({
		go,
		said: go && text === "" ? (step.note ?? "") : text,
		...(by === undefined ? {} : { by: by.name }),
		told,
	});
}
