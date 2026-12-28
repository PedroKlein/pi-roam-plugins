// A script that waits for a person, through restarts and a Stop. On a whole server with real session workers, as only
// there a person's answer reaches the script.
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
import { PlanKind, type ReviewAnswer, type Step } from "../contract.ts";
import { partsOf } from "../src/steps.ts";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const PLAN = "tools.pedroklein__plan__plan__";

// The test's model gives every conversation the same script, and only the main one may call `run`.
const FLOW = `
	const main = await (async () => ${PLAN}run({ step: "x", task: "x" }))().catch(({ message }) => /no plan/.test(message));
	if (main !== true) {
		const say = (note) => Promise.allSettled(["ask", "guard"].map((part) =>
			${PLAN}step({ step: "update", part, status: "doing", note })));
		await say("At work");
		await new Promise((resolve) => setTimeout(resolve, 3000));
		await say("Still at work");
		return;
	}

	await ${PLAN}make({ title: "Move the plugins", steps: [
		{ id: "update", title: "Update each plugin" },
		{ id: "review", title: "Look over the changes", after: ["update"], review: true },
		{ id: "open", title: "Open the pull requests", after: ["review"] },
	] });

	await Promise.all(["ask", "guard"].map((part) => ${PLAN}run({ step: "update", part, task: "Move " + part })));
	const answers = [await ${PLAN}wait({ step: "review", show: "Both pass their tests." })];

	while (!answers.at(-1).go) {
		await ${PLAN}run({ step: "update", part: "your note", task: answers.at(-1).said });
		answers.push(await ${PLAN}wait({ step: "review", show: "The note is done.".padEnd(3000, ".") }));
	}

	await ${PLAN}step({ step: "review", status: "done", note: "Approved" });
	await ${PLAN}step({ step: "open", status: "done", note: JSON.stringify(answers.map(({ go, said }) => [go, said])) });
`;

let t: TestServer;
let owner: PagePerson;
let session: SessionId;

beforeEach(async () => {
	t = await testServer({ plugins: [ROOT, TEST_MODEL_PROVIDER, TEST_PLACES], bases: "installed" }, context);
	owner = await machineOwner(t, context);
	session = await started();
});

afterEach(async () => t.close(context));

it("goes round again on what the person wrote, and on once they say so, through restarts", async () => {
	await bothAtWork();
	t = await t.restart(context);

	const first = await asked();
	t = await t.restart(context);
	await answer(first, { go: false, said: "Keep Guard on 1.12 too." });

	await answer(await asked(first), { go: true });
	await stepIs("open", ({ status }) => status === "done");

	const [update, review, open] = await steps();
	assert.equal(open?.note, '[[false,"Keep Guard on 1.12 too."],[true,""]]');

	assert.deepEqual(
		[review?.status, review?.note, review?.sentBack?.text],
		["done", undefined, "Keep Guard on 1.12 too."],
	);

	assert.deepEqual(
		update?.parts?.map(({ name, status, round }) => [name, status, round]),
		[
			["ask", "done", 1],
			["guard", "done", 1],
			["your note", "done", 2],
		],
	);
});

it("goes on by itself when the worker was killed", async () => {
	await bothAtWork();

	for (const worker of Object.values(await t.workers(context))) {
		process.kill((worker as { pid: number }).pid, "SIGKILL");
	}

	// Somebody looks at the session, which starts its worker again.
	await watched(async () => {
		await answer(await asked(), { go: true });
		await stepIs("open", ({ status }) => status === "done");
	});
});

it("goes on when the person skips the step it waits at", async () => {
	const request = await asked();

	await onPlan(async (plan, ctx) => {
		const { withdraw } = (await withTicks(plan, "edit")?.change({ skip: ["review"], why: "No need" }, ctx)) ?? {};
		assert.deepEqual(withdraw, [request]);
	});

	await as(async (ctx) => (await ctx.get(Request, { request })).decline?.({}, ctx));
	await stepIs("open", ({ status }) => status === "done");
	assert.equal((await steps()).at(-1)?.note, '[[true,"No need"]]');
});

it("stops its subagents with a Stop, and says so in the plan", async () => {
	await bothAtWork();

	await as(async (ctx) => {
		const feed = await ctx.get(AgentConversation, { session, conversation: ROOT_MAIN });
		await withTicks(feed, "stop")?.abort(ctx);
	});

	await stepIs("update", ({ status }) => status === "stuck");
	// Longer than a subagent waits before it speaks again.
	await new Promise((resolve) => setTimeout(resolve, 4000));
	const [update] = await steps();

	assert.deepEqual(
		(update === undefined ? [] : partsOf(update)).map(({ status, note }) => [status, note]),
		[
			["stuck", "Stopped"],
			["stuck", "Stopped"],
		],
	);
});

async function bothAtWork(): Promise<void> {
	await stepIs("update", (step) => partsOf(step).filter(({ note }) => note === "At work").length === 2);
}

/** A session whose agent runs `FLOW` at once. */
async function started(): Promise<SessionId> {
	const home = await t.host.root(async (ctx) => {
		const things = await ctx.get(Things, {});
		const by = { kind: "person", person: owner.person } as const;
		const at = { workspace: await things.pi({}, ctx), name: "Home", input: {}, by };

		return (await makeWorkspace(things, Place, at, ctx)).workspace;
	}, context);

	const script = [callAnswer("codemode", { code: FLOW }), "Moved."];
	const provider = await testModelProvider(t, { workspace: home, by: owner, script }, context);
	const model = { provider, model: ids.model("faux-1"), thinking: "off" } as const;

	const made = await t.host.root(async (ctx) => {
		const things = await ctx.get(Things, {});
		const by = { kind: "person", person: owner.person } as const;
		const at = { workspace: home, name: "Move the plugins", input: { model }, by };

		return sessionOf((await makeWorkspace(things, SessionWorkspace, at, ctx)).workspace);
	}, context);

	await as(async (ctx) => {
		const feed = await ctx.get(AgentConversation, { session: made, conversation: ROOT_MAIN });
		await withTicks(feed, "send")?.submit({ parts: ["Go."], whenBusy: "steer", requestId: uuidv7() }, ctx);
	});

	return made;
}

async function watched(run: () => Promise<void>): Promise<void> {
	await as(async (ctx) => {
		const read = withTicks(await ctx.get(AgentConversation, { session, conversation: ROOT_MAIN }), "read");
		const watching = await read?.view.watch(ctx);
		await run();
		await watching?.stop();
	});
}

type PlanRef = Awaited<ReturnType<typeof planOf>>;

async function planOf(ctx: Ctx<PiRoamPrincipal>) {
	const { list } = await ctx.get(ThingsList, { workspace: session, kind: PlanKind.name, from: "" });
	const [row] = (await until(list, ({ rows }) => rows.length > 0, within("the plan's row", ctx))).rows;
	const thing = row === undefined ? undefined : idOf(PlanKind, row);
	assert.ok(thing);

	return ctx.get(PlanKind.contract, { workspace: session, thing });
}

async function onPlan<T>(run: (plan: PlanRef, ctx: Ctx<PiRoamPrincipal>) => Promise<T>): Promise<T> {
	return as(async (ctx) => run(await planOf(ctx), ctx));
}

async function stepIs(id: string, holds: (step: Step) => boolean): Promise<void> {
	await onPlan(async (plan, ctx) => {
		const read = withTicks(plan, "read");
		assert.ok(read);
		await until(read.steps, (now) => now.some((step) => step.id === id && holds(step)), within(`step ${id}`, ctx));
	});
}

async function steps(): Promise<readonly Step[]> {
	return onPlan(async (plan, ctx) => {
		const read = withTicks(plan, "read");
		assert.ok(read);

		return [...(await until(read.steps, () => true, ctx))];
	});
}

/** The request that waits in the Inbox, other than `before`. */
async function asked(before?: RequestId): Promise<RequestId> {
	return as(async (ctx) => {
		const inbox = await ctx.get(RequestInbox, {});
		const watching = await inbox.revision.watch(ctx);

		try {
			for (;;) {
				const revision = inbox.revision.value;
				const row = (await inbox.actionablePage({ limit: 10 }, ctx)).rows.find(({ request }) => request !== before);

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

async function answer(request: RequestId, given: ReviewAnswer): Promise<void> {
	await as(async (ctx) => (await ctx.get(Request, { request })).answer?.({ answer: given }, ctx));
}

async function as<T>(fn: (ctx: Ctx<PiRoamPrincipal>) => Promise<T>): Promise<T> {
	return (await t.client(owner, context)).root(fn, context);
}
