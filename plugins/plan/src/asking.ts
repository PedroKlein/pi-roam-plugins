// A person's step: asked for once it is free, as a request in their Inbox, and its answer brought back to the plan and
// to the agent. Nothing blocks: a background task waits, also over a restart.
import {
	agentTool,
	type Context,
	isChordError,
	type PersonId,
	type RequestId,
	SessionRequestWrites,
} from "@earendil-works/pi-roam/v1";
import {
	chord,
	defineTask,
	RequestSettled,
	raiseAsAgents,
	type ToolExecutionApi,
	withRequestInvocation,
} from "@earendil-works/pi-roam/v1/worker";
import { getThingWith } from "@earendil-works/pi-roam/v1/worker/harness";
import {
	type Answered,
	AnsweredEntry,
	type Edited,
	type PlanId,
	PlanKind,
	type Step,
	type StepAnswer,
	YourStep,
} from "../contract.ts";
import { planPlugin } from "../plugin.ts";
import { freeSteps, heldBy } from "./steps.ts";

interface Asking {
	readonly plan: PlanId;
	readonly step: string;
	readonly input: { title: string; detail?: string; doneWhen?: string; holds: string[] };
	/** The one person asked; everyone here without. */
	readonly to?: PersonId;
	readonly callId: string;
}

type State = { phase: "ask"; attempt: number } | { phase: "answered"; request: RequestId };
type Invocation = Parameters<typeof withRequestInvocation>[0];

const ATTEMPTS = 5;
const RETRY_MS = 2000;
const DONE = { status: "terminal", outcome: { status: "completed", result: null } } as const;

/** Asks the person in the name of a waiting task (the same task asks once); nothing when the step no longer needs it. */
async function ask(
	{ plan, step, input, to, callId }: Asking,
	{ taskId, conversationId }: Pick<Invocation, "taskId" | "conversationId">,
	context: Context,
): Promise<RequestId | undefined> {
	const { request } = await raiseAsAgents(
		YourStep,
		{ input, why: "", ...(to === undefined ? {} : { to: [to] }) },
		withRequestInvocation({ taskId, conversationId, callId }, context),
	);

	const needed = await chord(
		async (ctx) => (await getThingWith(PlanKind, plan, "edit", ctx)).asked({ step, request }, ctx),
		context,
	);

	if (needed) {
		return request;
	}

	await withdraw([request], context);

	return undefined;
}

export const AskPerson = defineTask<Asking, State, null>({
	name: planPlugin.id("ask-person"),
	version: 1,
	initial: () => ({ phase: "ask", attempt: 1 }),
	phases: {
		ask: async (task, runtime, context) => {
			let request: RequestId | undefined;

			try {
				request = await ask(task.input, runtime, context);
			} catch (error) {
				runtime.signal.throwIfAborted();
				const { attempt } = task.state.checkpoint;

				if (attempt >= ATTEMPTS) {
					throw error;
				}

				await runtime.sleepUntil(runtime.now() + RETRY_MS, { phase: "ask", attempt: attempt + 1 }, context);

				return;
			}

			await runtime.commit(
				() =>
					request === undefined
						? DONE
						: {
								status: "sleeping",
								signals: [RequestSettled.key(request)],
								checkpoint: { phase: "answered", request },
							},
				context,
			);
		},
		answered: async (task, runtime, context) => {
			const { request } = task.state.checkpoint;
			const { plan, step: id, input, callId } = task.input;
			const signal = await runtime.readSignal(RequestSettled, request, context);
			const settled = signal?.kind === "value" ? signal.value : undefined;

			if (settled === undefined || settled.status === "closed") {
				await runtime.commit(() => DONE, context);

				return;
			}

			// The server checked a resolved request's result against the request type's answer.
			const answer: StepAnswer = settled.status === "resolved" ? (settled.result as StepAnswer) : { did: false };

			const { steps, applied, by } = await chord(async (ctx) => {
				const ref = await getThingWith(PlanKind, plan, "edit", ctx);
				const note = answer.said === undefined ? {} : { note: answer.said };
				const step = ref.steps.value.find((each) => each.id === id);

				if (step?.request !== request || step.status !== "todo") {
					return { steps: ref.steps.value, applied: settled.status === "resolved", by: step?.doneBy };
				}

				const edited = await ref.mark({ step: id, status: answer.did ? "done" : "stuck", ...note }, ctx);

				return {
					steps: edited.steps,
					applied: true,
					by: edited.steps.find((each) => each.id === id)?.doneBy,
				};
			}, context);

			const conversation = await runtime.conversation(runtime.conversationId, context);

			await runtime.commit(async (tx) => {
				if (applied) {
					const said: Answered = { title: input.title, ...answer, ...(by === undefined ? {} : { by }) };

					await conversation?.admit(tx, {
						type: "input",
						whenBusy: "steer",
						onAbort: "keep",
						content: answeredText(id, said, steps),
						entry: { kind: AnsweredEntry.kind, data: said },
					});
				}

				for (const next of toAsk(steps)) {
					await tx.createTask(AskPerson, asking(plan, next, steps, callId), {
						ownership: { kind: "conversation" },
						conversationId: runtime.conversationId,
						background: true,
					});
				}

				return DONE;
			}, context);
		},
	},
	abort: async (_task, runtime, context) =>
		runtime.commit(() => ({ status: "terminal", outcome: { status: "aborted" } }), context),
});

/** After an agent's write: asks the person for each step of theirs that is free now, and withdraws what is pointless. */
export async function followUp(
	plan: PlanId,
	{ steps, withdraw: pointless }: Edited,
	api: Pick<ToolExecutionApi, "conversationId" | "callId" | "commit">,
	context: Context,
): Promise<void> {
	await withdraw(pointless, context);
	const { conversationId, callId } = api;

	for (const step of toAsk(steps)) {
		const input = asking(plan, step, steps, callId);

		const taskId = await api.commit(
			async (tx) =>
				tx.createTask(AskPerson, input, {
					ownership: { kind: "conversation" },
					conversationId,
					background: true,
				}),
			context,
		);

		await ask(input, { taskId, conversationId }, context);
	}
}

function toAsk(steps: readonly Step[]): Step[] {
	return freeSteps(steps).filter((step) => step.yours && step.review !== true && step.request === undefined);
}

function asking(plan: PlanId, step: Step, steps: readonly Step[], callId: string): Asking {
	const { id, title, detail, doneWhen, who } = step;

	return {
		plan,
		step: id,
		...(who === undefined ? {} : { to: who.person }),
		callId,
		input: {
			title,
			...(detail === undefined ? {} : { detail }),
			...(doneWhen === undefined ? {} : { doneWhen }),
			holds: heldBy(step, steps).map((each) => each.title),
		},
	};
}

export async function withdraw(requests: readonly RequestId[], context: Context): Promise<void> {
	for (const request of requests) {
		try {
			await chord(async (ctx) => {
				const { principal } = ctx;

				if (principal?.kind === "worker") {
					await (await ctx.get(SessionRequestWrites, { session: principal.session })).withdraw({ request }, ctx);
				}
			}, context);
		} catch (error) {
			// Another session asked, so only it can take the question back. An answer to a closed step changes nothing.
			if (!isChordError(error, "forbidden")) {
				throw error;
			}
		}
	}
}

function answeredText(id: string, { title, did, said, by }: Answered, steps: readonly Step[]): string {
	const free = freeSteps(steps)
		.filter((step) => !step.yours)
		.map((step) => step.id);

	const name = by?.name ?? "Someone here";

	return [
		`${name} ${did ? "did" : "can't do"} the step "${title}" (${id}).`,
		...(said === undefined || said === "" ? [] : [`They said: ${said}`]),
		did
			? `Free to start now: ${free.length === 0 ? "nothing new" : free.join(", ")}.`
			: `It is marked stuck. Find another way with ${agentTool(PlanKind.name, "change")}, or talk to them.`,
	].join("\n");
}
