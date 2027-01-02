// A person's step from the Inbox to the plan and back to the agent. On a whole server with real session workers, as
// only there an answer reaches the task that waits for it.
import assert from "node:assert/strict";
import { afterEach, beforeEach, it } from "node:test";
import {
	BACKGROUND_CONTEXT as context,
	participant,
	RequestInbox,
	type SessionId,
	until,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import { AgentConversation, ROOT_MAIN } from "@earendil-works/pi-roam/v1/sessions";
import { callAnswer, type PagePerson, person, within } from "@earendil-works/pi-roam/v1/testing";
import type { ConversationView, EntryRecord } from "@earendil-works/pi-roam/v1/web";
import { AnsweredEntry, type NewStep } from "../contract.ts";
import { answer, as, asked, PLAN, say, sessionSaying, stepIs, type World, world } from "./world.ts";

const VERSION: NewStep = { id: "version", title: "Check the Roam version", yours: true };
const SIGN_IN: NewStep = { id: "sign-in", title: "Sign in", yours: true, after: ["version"] };
const OPEN: NewStep = { id: "open", title: "Open the pull request", after: ["version"] };

let w: World;

beforeEach(async () => {
	w = await world();
});

afterEach(async () => w.server.close(context));

it("brings the answer to the plan and the agent, and asks for the step it frees, also after a restart", async () => {
	const session = await waitingAfter([planning([VERSION, SIGN_IN, OPEN]), "Waiting.", "Thanks."]);
	const request = await asked(w);
	assert.equal(await waiting(w.owner), 1);
	w.server = await w.server.restart(context);
	await answer(w, request, { did: true, said: "1.12.0" });
	await stepIs(w, session, "version", (step) => step.status === "done" && step.note === "1.12.0");

	assert.equal(
		await toldBefore(session, "Thanks."),
		`${w.owner.name} did the step "Check the Roam version" (version).\nThey said: 1.12.0\nFree to start now: open.`,
	);

	await stepIs(w, session, "sign-in", (step) => step.request !== undefined && step.request !== request);
	assert.deepEqual(w.server.errors, []);
});

it("is stuck when the person can't do it, and asked again when put back", async () => {
	const session = await waitingAfter([
		planning([VERSION]),
		"Waiting.",
		scripted("step", { step: "version", status: "todo" }),
		"Asked again.",
	]);

	const request = await asked(w);
	await answer(w, request, { did: false, said: "No access" });

	assert.match(
		(await toldBefore(session, "Asked again.")) ?? "",
		new RegExp(`^${w.owner.name} can't do the step[\\s\\S]*No access[\\s\\S]*marked stuck`),
	);

	await stepIs(w, session, "version", (step) => step.status === "todo" && step.request !== request);
});

it("asks the one person a step names, and says who did it", async () => {
	const { ana, ben } = await withPeople();

	const session = await waitingAfter([
		scripted("make", { title: "Ship", steps: [{ id: "release", title: "Release it", who: "ben" }] }),
		"Waiting.",
		"Thanks.",
	]);

	const request = await asked(w, ben);
	assert.equal(await waiting(ana), 0);
	assert.equal(await waiting(w.owner), 0);
	await answer(w, request, { did: true, said: "2.4 is live" }, ben);

	await stepIs(
		w,
		session,
		"release",
		(step) => step.yours && step.who?.name === "Ben" && step.doneBy?.person === ben.person,
	);

	assert.match((await toldBefore(session, "Thanks.")) ?? "", /^Ben did the step "Release it" \(release\)\.\n/);
});

it("asks someone else when a step changes hands, and refuses a name nobody here has", async () => {
	const { ana, ben } = await withPeople();
	const release = { id: "release", title: "Release it", who: "Ben" };

	const session = await waitingAfter([
		scripted("make", { title: "Ship", steps: [release] }),
		"Waiting.",
		scripted("change", { why: "Ben is away.", edit: [{ id: "release", who: "Ana" }] }),
		"Asked Ana.",
		scripted("change", { why: "Ana is away.", edit: [{ id: "release", who: "Zoe" }] }),
		"No Zoe.",
	]);

	await asked(w, ben);
	await say(w, session, "Ben is away.");
	await said(session, "Asked Ana.");
	await asked(w, ana);
	assert.equal(await waiting(ben), 0);
	await say(w, session, "Ask Zoe.");
	const results = (await said(session, "No Zoe.")).entries.filter(({ kind }) => kind === "pi.tool-result").map(textOf);
	assert.match(results.at(-1) ?? "", /Nobody here is called "Zoe"\. Give one of these by name or id: .*Ana \(/);
	assert.equal(await waiting(ana), 1);
});

async function withPeople() {
	const joined = async (name: string) => person(w.server, { name, in: [w.home], role: participant }, context);

	return { ana: await joined("Ana"), ben: await joined("Ben") };
}

function scripted(tool: string, args: object): string {
	return callAnswer("codemode", { code: `return await ${PLAN}${tool}(${JSON.stringify(args)});` });
}

function planning(steps: readonly NewStep[]): string {
	return scripted("make", { title: "Port the page tests", steps });
}

/** A session whose agent went through `script`'s first two answers. */
async function waitingAfter(script: readonly string[]): Promise<SessionId> {
	const session = await sessionSaying(w, script);
	await said(session, "Waiting.");

	return session;
}

async function said(session: SessionId, text: string): Promise<ConversationView> {
	return as(w, async (ctx) => {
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

async function waiting(who: PagePerson): Promise<number> {
	return as(w, async (ctx) => (await ctx.get(RequestInbox, {})).count({}, ctx), who);
}
