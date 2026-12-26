// What a person does to a step from the page. A step that was asked for in their Inbox is answered there too, so it
// never stays open in one place and closed in the other.
import { type Context, Request, type RequestId, type SessionId, uuidv7, withTicks } from "@earendil-works/pi-roam/v1";
import type { ConversationKey } from "@earendil-works/pi-roam/v1/harness";
import { AgentConversation } from "@earendil-works/pi-roam/v1/sessions";
import type { Held, useHost } from "@earendil-works/pi-roam/v1/web";
import type { PlanKind, Step } from "../contract.ts";

export const PLAN_READ = ["name", "steps"] as const;

export type HeldPlan = Held<(typeof PlanKind)["contract"], typeof PLAN_READ>;
type Edit = NonNullable<HeldPlan["can"]["edit"]>;
type PageHost = ReturnType<typeof useHost>;

export async function doneByPerson(edit: Edit, step: Step, host: PageHost, context: Context): Promise<void> {
	if (step.status === "todo" && step.request !== undefined) {
		const { request } = step;

		await host.root(
			async (ctx) => (await ctx.get(Request, { request })).answer?.({ answer: { did: true } }, ctx),
			context,
		);

		return;
	}

	await withdrawn((await edit.mark({ step: step.id, status: "done" }, context)).withdraw, host, context);
}

export async function skipped(edit: Edit, steps: readonly Step[], host: PageHost, context: Context): Promise<void> {
	const { withdraw } = await edit.change({ skip: steps.map(({ id }) => id) }, context);
	await withdrawn(withdraw, host, context);
}

async function withdrawn(requests: readonly RequestId[], host: PageHost, context: Context): Promise<void> {
	await host.root(async (ctx) => {
		for (const request of requests) {
			await (await ctx.get(Request, { request })).decline?.({}, ctx);
		}
	}, context);
}

export async function send(
	host: PageHost,
	{ session, conversation }: { session: SessionId; conversation: ConversationKey },
	text: string,
	context: Context,
): Promise<void> {
	await host.root(async (ctx) => {
		const feed = await ctx.get(AgentConversation, { session, conversation });
		await withTicks(feed, "send")?.submit({ parts: [text], whenBusy: "steer", requestId: uuidv7() }, ctx);
	}, context);
}
