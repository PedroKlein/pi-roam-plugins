// A server with real session workers and scripted models, for the tests where a person answers an agent, and what those
// and the tests of one worker read of a plan and the Inbox.
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import {
	type Ctx,
	BACKGROUND_CONTEXT as context,
	idOf,
	type PiRoamPrincipal,
	Request,
	type RequestId,
	RequestInbox,
	type SessionId,
	sessionOf,
	ThingsList,
	until,
	uuidv7,
	type WorkspaceId,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import { makeWorkspace, Things } from "@earendil-works/pi-roam/v1/server";
import { AgentConversation, ROOT_MAIN, SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import {
	ids,
	owner as machineOwner,
	type PagePerson,
	Place,
	TEST_MODEL_PROVIDER,
	TEST_PLACES,
	type TestServer,
	testModelProvider,
	testServer,
	within,
} from "@earendil-works/pi-roam/v1/testing";
import { PlanKind, type ReviewAnswer, type Script, type Step, type StepAnswer } from "../contract.ts";

export const ROOT = fileURLToPath(new URL("../", import.meta.url));

export const PLAN = "tools.pedroklein__plan__plan__";

/** A server and its owner. */
export interface Site {
	server: TestServer;
	readonly owner: PagePerson;
}

export interface World extends Site {
	readonly home: WorkspaceId;
}

export async function world(): Promise<World> {
	const server = await testServer({ plugins: [ROOT, TEST_MODEL_PROVIDER, TEST_PLACES], bases: "installed" }, context);
	const owner = await machineOwner(server, context);

	const home = await server.host.root(async (ctx) => {
		const things = await ctx.get(Things, {});
		const by = { kind: "person", person: owner.person } as const;
		const at = { workspace: await things.pi({}, ctx), name: "Home", input: {}, by };

		return (await makeWorkspace(things, Place, at, ctx)).workspace;
	}, context);

	return { server, owner, home };
}

/** A session whose agent is told to go and says `script`, one a turn. */
export async function sessionSaying(w: World, script: readonly string[]): Promise<SessionId> {
	const provider = await testModelProvider(w.server, { workspace: w.home, by: w.owner, script }, context);
	const model = { provider, model: ids.model("faux-1"), thinking: "off" } as const;

	const session = await w.server.host.root(async (ctx) => {
		const by = { kind: "person", person: w.owner.person } as const;
		const at = { workspace: w.home, name: "Port the page tests", input: { model }, by };

		return sessionOf((await makeWorkspace(await ctx.get(Things, {}), SessionWorkspace, at, ctx)).workspace);
	}, context);

	await say(w, session, "Go.");

	return session;
}

export async function as<T>(w: Site, fn: (ctx: Ctx<PiRoamPrincipal>) => Promise<T>, who = w.owner): Promise<T> {
	return (await w.server.client(who, context)).root(fn, context);
}

export async function say(w: Site, session: SessionId, text: string): Promise<void> {
	await as(w, async (ctx) => {
		const feed = await ctx.get(AgentConversation, { session, conversation: ROOT_MAIN });
		await withTicks(feed, "send")?.submit({ parts: [text], whenBusy: "steer", requestId: uuidv7() }, ctx);
	});
}

/** What `work` does with the newest plan of `workspace`, once there is one. */
export async function onPlan<T>(
	w: Site,
	workspace: WorkspaceId,
	work: (plan: Awaited<ReturnType<typeof planIn>>, ctx: Ctx<PiRoamPrincipal>) => Promise<T>,
): Promise<T> {
	return as(w, async (ctx) => work(await planIn(workspace, ctx), ctx));
}

async function planIn(workspace: WorkspaceId, ctx: Ctx<PiRoamPrincipal>) {
	const { list } = await ctx.get(ThingsList, { workspace, kind: PlanKind.name, from: "" });
	const row = (await until(list, ({ rows }) => rows.length > 0, within("the plan's row", ctx))).rows.at(-1);
	const thing = row === undefined ? undefined : idOf(PlanKind, row);
	assert.ok(thing);

	return ctx.get(PlanKind.contract, { workspace, thing });
}

export async function planNow(w: Site, workspace: WorkspaceId): Promise<{ steps: Step[]; script: Script | null }> {
	return onPlan(w, workspace, async (plan, ctx) => {
		const read = withTicks(plan, "read");
		assert.ok(read);

		return {
			steps: [...(await until(read.steps, () => true, ctx))],
			script: await until(read.script, () => true, ctx),
		};
	});
}

export async function stepIs(w: Site, session: SessionId, id: string, holds: (step: Step) => boolean): Promise<void> {
	await onPlan(w, session, async (plan, ctx) => {
		const read = withTicks(plan, "read");
		assert.ok(read);
		await until(read.steps, (now) => now.some((step) => step.id === id && holds(step)), within(`step ${id}`, ctx));
	});
}

/** What `ok` makes of the requests in the Inbox of `who`, once it makes something of them. */
export async function inbox<T>(w: Site, ok: (requests: RequestId[]) => T | undefined, who = w.owner): Promise<T> {
	return as(
		w,
		async (ctx) => {
			const box = await ctx.get(RequestInbox, {});
			const watching = await box.revision.watch(ctx);

			try {
				for (;;) {
					const revision = box.revision.value;
					const found = ok((await box.actionablePage({ limit: 10 }, ctx)).rows.map(({ request }) => request));

					if (found !== undefined) {
						return found;
					}

					await until(box.revision, (now) => now !== revision, within("the Inbox", ctx));
				}
			} finally {
				await watching.stop();
			}
		},
		who,
	);
}

/** The request that waits in the Inbox of `who`, other than `before`. */
export async function asked(w: Site, who = w.owner, before?: RequestId): Promise<RequestId> {
	return inbox(w, (requests) => requests.find((request) => request !== before), who);
}

export async function answer(
	w: Site,
	request: RequestId,
	given: StepAnswer | ReviewAnswer,
	who = w.owner,
): Promise<void> {
	await as(w, async (ctx) => (await ctx.get(Request, { request })).answer?.({ answer: given }, ctx), who);
}
