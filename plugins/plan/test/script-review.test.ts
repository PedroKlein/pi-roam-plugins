// A script that waits for a person, through restarts and a Stop. On a whole server with real session workers, as only
// there a person's answer reaches the script.
import assert from "node:assert/strict";
import { afterEach, beforeEach, it } from "node:test";
import { BACKGROUND_CONTEXT as context, Request, type SessionId, withTicks } from "@earendil-works/pi-roam/v1";
import { AgentConversation, ROOT_MAIN } from "@earendil-works/pi-roam/v1/sessions";
import { callAnswer } from "@earendil-works/pi-roam/v1/testing";
import { partsOf } from "../src/steps.ts";
import { answer, as, asked, onPlan, PLAN, planNow, sessionSaying, stepIs, type World, world } from "./world.ts";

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

let w: World;
let session: SessionId;

beforeEach(async () => {
	w = await world();
	session = await sessionSaying(w, [callAnswer("codemode", { code: FLOW }), "Moved."]);
});

afterEach(async () => w.server.close(context));

it("goes round again on what the person wrote, and on once they say so, through restarts", async () => {
	await bothAtWork();
	w.server = await w.server.restart(context);

	const first = await asked(w);
	w.server = await w.server.restart(context);
	await answer(w, first, { go: false, said: "Keep Guard on 1.12 too." });

	await answer(w, await asked(w, w.owner, first), { go: true });
	await stepIs(w, session, "open", ({ status }) => status === "done");

	const [update, review, open] = (await planNow(w, session)).steps;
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

	for (const worker of Object.values(await w.server.workers(context))) {
		process.kill((worker as { pid: number }).pid, "SIGKILL");
	}

	// Somebody looks at the session, which starts its worker again.
	await watched(async () => {
		await answer(w, await asked(w), { go: true });
		await stepIs(w, session, "open", ({ status }) => status === "done");
	});
});

it("goes on when the person skips the step it waits at", async () => {
	const request = await asked(w);

	await onPlan(w, session, async (plan, ctx) => {
		const { withdraw } = (await withTicks(plan, "edit")?.change({ skip: ["review"], why: "No need" }, ctx)) ?? {};
		assert.deepEqual(withdraw, [request]);
	});

	await as(w, async (ctx) => (await ctx.get(Request, { request })).decline?.({}, ctx));
	await stepIs(w, session, "open", ({ status }) => status === "done");
	assert.equal((await planNow(w, session)).steps.at(-1)?.note, '[[true,"No need"]]');
});

it("stops its subagents with a Stop, and says so in the plan", async () => {
	await bothAtWork();

	await as(w, async (ctx) => {
		const feed = await ctx.get(AgentConversation, { session, conversation: ROOT_MAIN });
		await withTicks(feed, "stop")?.abort(ctx);
	});

	await stepIs(w, session, "update", ({ status }) => status === "stuck");
	// Longer than a subagent waits before it speaks again.
	await new Promise((resolve) => setTimeout(resolve, 4000));
	const [update] = (await planNow(w, session)).steps;

	assert.deepEqual(
		(update === undefined ? [] : partsOf(update)).map(({ status, note }) => [status, note]),
		[
			["stuck", "Stopped"],
			["stuck", "Stopped"],
		],
	);
});

async function bothAtWork(): Promise<void> {
	await stepIs(w, session, "update", (step) => partsOf(step).filter(({ note }) => note === "At work").length === 2);
}

async function watched(run: () => Promise<void>): Promise<void> {
	await as(w, async (ctx) => {
		const read = withTicks(await ctx.get(AgentConversation, { session, conversation: ROOT_MAIN }), "read");
		const watching = await read?.view.watch(ctx);
		await run();
		await watching?.stop();
	});
}
