// Copies the sign-ins a person allowed into the asking conversation's browser, and tells the agent how it went. The
// request is raised in this task's name, so Pi Roam wakes the task when it settles, after a restart too.
import type { Context, Ctx, Reference, RequestId, SessionId } from "@earendil-works/pi-roam/v1";
import {
	chord,
	defineTask,
	RequestSettled,
	type RequestSettledValue,
	raiseAsAgents,
	withRequestInvocation,
} from "@earendil-works/pi-roam/v1/worker";
import { BrowserView, CopySignIns, type SignInsInput } from "../contract.ts";
import { browserPlugin } from "../plugin.ts";

/** What an agent asked to copy, from which call. */
export interface AskedSites {
	readonly input: SignInsInput;
	readonly session: SessionId;
	readonly callId: string;
}

type State = { phase: "raise" } | { phase: "answered"; request: RequestId };

const DONE = { status: "terminal", outcome: { status: "completed", result: null } } as const;

/**
 * Asks the device's owner, whose browser it is, in the name of a copying task. Again for the same task, it answers the
 * same request.
 */
export async function raiseCopy(
	{ input, session, callId }: AskedSites,
	task: Pick<Parameters<typeof withRequestInvocation>[0], "taskId" | "conversationId">,
	context: Context,
): ReturnType<typeof raiseAsAgents> {
	const { taskId, conversationId } = task;

	const { person } = await chord(async (ctx) => (await viewOf({ session, input }, ctx)).owner({}, ctx), context);

	return raiseAsAgents(
		CopySignIns,
		{ input, why: "", to: [person] },
		withRequestInvocation({ taskId, conversationId, callId }, context),
	);
}

export const Copying = defineTask<AskedSites, State, null>({
	name: browserPlugin.id("copying"),
	version: 1,
	initial: () => ({ phase: "raise" }),
	phases: {
		raise: async (task, runtime, context) => {
			const { request } = await raiseCopy(task.input, runtime, context);

			await runtime.commit(
				() => ({
					status: "sleeping",
					signals: [RequestSettled.key(request)],
					checkpoint: { phase: "answered", request },
				}),
				context,
			);
		},
		answered: async (task, runtime, context) => {
			const signal = await runtime.readSignal(RequestSettled, task.state.checkpoint.request, context);
			const { request } = task.state.checkpoint;
			const words = signal?.kind === "value" ? await outcome(task.input, request, signal.value, context) : undefined;
			const conversation = await runtime.conversation(runtime.conversationId, context);

			await runtime.commit(async (tx) => {
				if (words !== undefined) {
					await conversation?.admit(tx, { type: "input", whenBusy: "steer", onAbort: "keep", content: words });
				}

				return DONE;
			}, context);
		},
	},
	abort: async (_task, runtime, context) =>
		runtime.commit(() => ({ status: "terminal", outcome: { status: "aborted" } }), context),
});

async function viewOf(
	{ session, input }: Pick<AskedSites, "session" | "input">,
	ctx: Ctx,
): Promise<Reference<typeof BrowserView>> {
	return ctx.get(BrowserView, { session, conversation: input.conversation });
}

/** Copies on a yes; what the agent is told, or nothing for a request withdrawn. */
async function outcome(
	asked: AskedSites,
	request: RequestId,
	{ status, result }: RequestSettledValue,
	context: Context,
): Promise<string | undefined> {
	const sites = asked.input.sites.join(", ");

	switch (status) {
		case "closed":
			return undefined;
		case "declined":
		case "expired":
			return `Nobody allowed copying the sign-ins for ${sites}. Go on without them, or ask the person to sign in with handoff.`;
		case "resolved":
			break;
	}

	// The server checked it against the request type's answer.
	if ((result as { allow?: unknown } | undefined)?.allow !== true) {
		return `The person didn't allow copying the sign-ins for ${sites}. Go on without them, or ask them to sign in with handoff.`;
	}

	try {
		const { copied, from } = await chord(
			async (ctx) => (await viewOf(asked, ctx)).copySignIns({ request, sites: asked.input.sites }, ctx),
			context,
		);

		return copied === 0
			? `${from} had no sign-ins for ${sites}. Ask the person to sign in with handoff.`
			: `Copied ${String(copied)} cookies for ${sites} from ${from} into your browser. Open the site again.`;
	} catch (error) {
		return `Copying the sign-ins for ${sites} failed: ${error instanceof Error ? error.message : String(error)}`;
	}
}
