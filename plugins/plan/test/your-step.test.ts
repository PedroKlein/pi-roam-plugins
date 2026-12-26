// A person's step from the Inbox to the plan and back to the agent. On a whole server with real session workers, as
// only there an answer reaches the task that waits for it.
import assert from "node:assert/strict";
import { afterEach, beforeEach, it } from "node:test";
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
	callAnswer,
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
import type { ConversationView, EntryRecord } from "@earendil-works/pi-roam/v1/web";
import { AnsweredEntry, type NewStep, PlanKind, type Step, type StepAnswer } from "../contract.ts";

const ROOT = fileURLToPath(new URL("../", import.meta.url));

const VERSION: NewStep = { id: "version", title: "Check the Roam version", yours: true };
const OPEN: NewStep = { id: "open", title: "Open the pull request", after: ["version"] };

let t: TestServer;
let owner: PagePerson;
let home: WorkspaceId;

beforeEach(async () => {
	t = await testServer({ plugins: [ROOT, TEST_MODEL_PROVIDER, TEST_PLACES], bases: "installed" }, context);
	owner = await machineOwner(t, context);

	home = await t.host.root(async (ctx) => {
		const things = await ctx.get(Things, {});
		const by = { kind: "person", person: owner.person } as const;
		const at = { workspace: await things.pi({}, ctx), name: "Home", input: {}, by };

		return (await makeWorkspace(things, Place, at, ctx)).workspace;
	}, context);
});

afterEach(async () => t.close(context));

it("writes the answer into the plan and tells the agent", async () => {
	const session = await sessionWith([planning([VERSION, OPEN]), "Waiting.", "Thanks."]);
	await answer(await asked(), { did: true, said: "1.12.0" });
	await stepIs(session, "version", (step) => step.status === "done" && step.note === "1.12.0");

	assert.equal(
		await toldBefore(session, "Thanks."),
		'The person did their step "Check the Roam version" (version).\nThey said: 1.12.0\nFree to start now: open.',
	);

	assert.deepEqual(t.errors, []);
});

it("asks for the next one that it frees, also after a restart", async () => {
	const session = await sessionWith([
		planning([VERSION, { id: "sign-in", title: "Sign in", yours: true, after: ["version"] }]),
		"Waiting.",
		"Thanks.",
	]);

	const request = await asked();
	t = await t.restart(context);
	await answer(request, { did: true });
	await stepIs(session, "sign-in", (step) => step.request !== undefined && step.request !== request);
});

it("is stuck when the person can't do it, and asked again when put back", async () => {
	const session = await sessionWith([
		planning([VERSION]),
		"Waiting.",
		scripted("step", { step: "version", status: "todo" }),
		"Asked again.",
	]);

	const request = await asked();
	await answer(request, { did: false, said: "No access" });

	assert.match(
		(await toldBefore(session, "Asked again.")) ?? "",
		/can't do their step[\s\S]*No access[\s\S]*marked stuck/,
	);

	await stepIs(session, "version", (step) => step.status === "todo" && step.request !== request);
});

function scripted(tool: string, args: object): string {
	return callAnswer("codemode", {
		code: `return await tools.pedroklein__plan__plan__${tool}(${JSON.stringify(args)});`,
	});
}

function planning(steps: readonly NewStep[]): string {
	return scripted("make", { title: "Port the page tests", steps });
}

/** A session whose agent went through `script`'s first two answers. */
async function sessionWith(script: readonly string[]): Promise<SessionId> {
	const provider = await testModelProvider(t, { workspace: home, by: owner, script }, context);
	const model = { provider, model: ids.model("faux-1"), thinking: "off" } as const;

	const session = await t.host.root(async (ctx) => {
		const things = await ctx.get(Things, {});
		const by = { kind: "person", person: owner.person } as const;
		const at = { workspace: home, name: "Port page tests", input: { model }, by };

		return sessionOf((await makeWorkspace(things, SessionWorkspace, at, ctx)).workspace);
	}, context);

	await as(async (ctx) => {
		const feed = await ctx.get(AgentConversation, { session, conversation: ROOT_MAIN });
		await withTicks(feed, "send")?.submit({ parts: ["Go."], whenBusy: "steer", requestId: uuidv7() }, ctx);
	});

	await said(session, "Waiting.");

	return session;
}

async function said(session: SessionId, text: string): Promise<ConversationView> {
	return as(async (ctx) => {
		const read = withTicks(await ctx.get(AgentConversation, { session, conversation: ROOT_MAIN }), "read");
		assert.ok(read);

		const has = (view: unknown): view is ConversationView =>
			(view as ConversationView | null)?.entries.some(
				(entry) => entry.kind === "pi.assistant" && textOf(entry) === text,
			) ?? false;

		const view = await until(read.view, has, within(`"${text}"`, ctx));
		assert.ok(has(view));

		return structuredClone(view);
	});
}

/** What the agent was told of the person's answer before it said `text`. */
async function toldBefore(session: SessionId, text: string): Promise<string | undefined> {
	const entry = (await said(session, text)).entries.find(({ kind }) => kind === AnsweredEntry.kind);

	return entry === undefined ? undefined : textOf(entry);
}

function textOf(entry: EntryRecord): string {
	const content = entry.model?.[0]?.content ?? "";

	return typeof content === "string"
		? content
		: content.map((part) => (part.type === "text" ? part.text : "")).join("");
}

async function stepIs(session: SessionId, id: string, holds: (step: Step) => boolean): Promise<void> {
	await as(async (ctx) => {
		const { list } = await ctx.get(ThingsList, { workspace: session, kind: PlanKind.name, from: "" });
		const [row] = (await until(list, ({ rows }) => rows.length > 0, within("the plan's row", ctx))).rows;
		const thing = row === undefined ? undefined : idOf(PlanKind, row);
		assert.ok(thing);
		const read = withTicks(await ctx.get(PlanKind.contract, { workspace: session, thing }), "read");
		assert.ok(read);
		await until(read.steps, (now) => now.some((step) => step.id === id && holds(step)), within(`step ${id}`, ctx));
	});
}

async function asked(): Promise<RequestId> {
	return as(async (ctx) => {
		const inbox = await ctx.get(RequestInbox, {});
		const watching = await inbox.revision.watch(ctx);

		try {
			for (;;) {
				const revision = inbox.revision.value;
				const [row] = (await inbox.actionablePage({ limit: 10 }, ctx)).rows;

				if (row !== undefined) {
					return row.request;
				}

				await until(inbox.revision, (now) => now !== revision, within("the request", ctx));
			}
		} finally {
			await watching.stop();
		}
	});
}

async function answer(request: RequestId, given: StepAnswer): Promise<void> {
	await as(async (ctx) => (await ctx.get(Request, { request })).answer?.({ answer: given }, ctx));
}

async function as<T>(fn: (ctx: Ctx<PiRoamPrincipal>) => Promise<T>): Promise<T> {
	return (await t.client(owner, context)).root(fn, context);
}
