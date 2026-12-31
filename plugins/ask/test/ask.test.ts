// Asking on a real server with real session workers and the test model: the agent goes on while a form is open and gets
// the answers in a message of their own, also after a restart; a form left to it, withdrawn or wrong.
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, it } from "node:test";
import { fileURLToPath } from "node:url";
import {
	type Ctx,
	BACKGROUND_CONTEXT as context,
	type FolderPath,
	idOf,
	type PiRoamPrincipal,
	participant,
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
import { Project } from "@earendil-works/pi-roam/v1/coding";
import { makeWorkspace, Things } from "@earendil-works/pi-roam/v1/server";
import { AgentConversation, AgentKind, SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import {
	callAnswer,
	ids,
	owner as machineOwner,
	type PagePerson,
	person,
	TEST_MODEL_PROVIDER,
	type TestServer,
	testModelProvider,
	testServer,
	within,
} from "@earendil-works/pi-roam/v1/testing";
import type { ConversationView, EntryRecord } from "@earendil-works/pi-roam/v1/web";
import { AnswersEntry } from "../contract.ts";

const ROOT = fileURLToPath(new URL("../", import.meta.url));

const STORE = {
	label: "Store",
	prompt: "Where should sessions live?",
	type: "single",
	options: [
		{ label: "Postgres", description: "One more table, no new service.", recommended: true },
		{ label: "Redis", description: "Fast, one more service to run." },
	],
};

const CHECKS = {
	label: "Checks",
	prompt: "Which checks?",
	type: "multi",
	options: [{ label: "Lint" }, { label: "E2E" }],
};

const NAME = { label: "Name", prompt: "What is it called?", type: "text" };

let t: TestServer;
let folder: FolderPath;
let owner: PagePerson;
let home: WorkspaceId;

beforeEach(async () => {
	folder = ids.folder(await mkdtemp(join(tmpdir(), "ask-e2e-")));
	t = await testServer({ plugins: [ROOT, TEST_MODEL_PROVIDER], bases: "installed" }, context);
	owner = await machineOwner(t, context);

	home = await t.host.root(async (ctx) => {
		const things = await ctx.get(Things, {});
		const by = { kind: "person", person: owner.person } as const;

		const made = await makeWorkspace(
			things,
			Project,
			{ workspace: await things.pi({}, ctx), name: "Home", input: { folder }, by },
			ctx,
		);

		return made.workspace;
	}, context);
});

afterEach(async () => {
	await t.close(context);
	await rm(folder, { recursive: true, force: true });
});

it("lets the agent go on while the form is open, then brings it every answer", async () => {
	const session = await sessionWith([asking([STORE, CHECKS, NAME]), "Working on the tests.", "Thanks."]);
	await say(session, "Go.");
	await answerIn(session, "Working on the tests.");

	const request = await asked();

	await as(owner, async (ctx) =>
		(await ctx.get(Request, { request })).answer?.(
			{
				answer: {
					answers: [
						{ picked: ["Postgres"], notes: { Postgres: "no new service" } },
						{ picked: ["Lint", "E2E"], custom: "a smoke test" },
						{ picked: [] },
					],
				},
			},
			ctx,
		),
	);

	const view = await answerIn(session, "Thanks.");

	assert.equal(
		answersIn(view),
		[
			`Answers to your questions from ${owner.name}:`,
			"- Store: Postgres",
			'    → on "Postgres": "no new service"',
			"- Checks: Lint, E2E, a smoke test",
			"- Name: (skipped: use your best judgment)",
		].join("\n"),
	);

	assert.deepEqual(t.errors, []);
});

it("tells the agent to decide when the person leaves it to them", async () => {
	const session = await sessionWith([asking([STORE]), "Waiting.", "Postgres, then."]);
	await say(session, "Go.");
	const request = await asked();
	await as(owner, async (ctx) => (await ctx.get(Request, { request })).decline?.({}, ctx));
	const view = await answerIn(session, "Postgres, then.");
	assert.equal(answersIn(view)?.split("\n")[0], `${owner.name} left this to you: Where should sessions live?`);
});

it("brings the answers after the server restarted", async () => {
	const session = await sessionWith([asking([STORE]), "Waiting.", "Thanks."]);
	await say(session, "Go.");
	await answerIn(session, "Waiting.");
	const request = await asked();
	t = await t.restart(context);

	await as(owner, async (ctx) =>
		(await ctx.get(Request, { request })).answer?.({ answer: { answers: [{ picked: ["Redis"] }] } }, ctx),
	);

	assert.match(answersIn(await answerIn(session, "Thanks.")) ?? "", /- Store: Redis/);
});

it("starts no turn for a form the agent withdrew", async () => {
	const session = await sessionWith([
		asking([STORE]),
		"Waiting.",
		script(
			"const open = await tools.pi__things__workspace__requests({}); " +
				"return await tools.pi__things__workspace__withdraw({ request: open.rows[0].request });",
		),
		"Withdrawn.",
		"Still here.",
	]);

	await say(session, "Go.");
	await answerIn(session, "Waiting.");
	await say(session, "Never mind.");
	await answerIn(session, "Withdrawn.");
	assert.equal(await inboxCount(), 0);
	await say(session, "Anything new?");
	assert.equal(answersIn(await answerIn(session, "Still here.")), undefined);
});

it("refuses a form that can't be answered, and an answer the form doesn't have", async () => {
	const session = await sessionWith([asking([{ ...STORE, options: [] }]), asking([STORE]), "Waiting."]);
	await say(session, "Go.");
	const view = await answerIn(session, "Waiting.");
	assert.match(toolResults(view)[0] ?? "", /"Store" needs options/);
	const request = await asked();

	for (const answers of [
		[{ picked: ["MySQL"] }],
		[{ picked: ["Redis", "Postgres"] }],
		[{ picked: [] }],
		[{ picked: ["Postgres"], notes: { Redis: "no" } }],
		[],
	]) {
		await assert.rejects(
			as(owner, async (ctx) => (await ctx.get(Request, { request })).answer?.({ answer: { answers } }, ctx)),
			JSON.stringify(answers),
		);
	}

	assert.equal(await inboxCount(), 1);
});

it("tells the agent what is wrong with an option's picture", async () => {
	const wireframe = (rows: string[], parts: object) => ({ wireframe: { rows, parts } });

	const refused = [
		[wireframe(["a a", "b"], { a: "", b: "" }), /every row needs the same number of names/],
		[wireframe(["a b", "b a"], { a: "", b: "" }), /"a" is not a rectangle/],
		[wireframe(["a b"], { a: "" }), /"b" is in rows but not in parts/],
		[wireframe(["a ."], { a: "", b: "" }), /"b" is in parts but not in rows/],
		[{ files: [{ path: "src/a.ts" }, { path: "src/a.ts" }] }, /"src\/a.ts" is listed twice/],
		[{ diagram: "```mermaid\nflowchart LR\n  A --> B\n```" }, /without a code fence/],
		[{ files: [{ path: "src" }, { path: "src/a.ts" }] }, /"src\/a.ts" lies in something listed as a file/],
	] as const;

	const session = await sessionWith([
		...refused.map(([picture]) => asking([{ ...STORE, options: [{ label: "Postgres", picture }] }])),
		"I give up.",
	]);

	await say(session, "Go.");
	const results = toolResults(await answerIn(session, "I give up."));

	for (const [index, [, problem]] of refused.entries()) {
		assert.match(results[index] ?? "", problem);
	}

	assert.equal(await inboxCount(), 0);
});

it("says who answered alone, and who left it to the agent", async () => {
	const { ana, ben } = await withPeople();
	const session = await sessionWith([asking([STORE]), "Waiting.", "Thanks.", asking([STORE]), "Again.", "Alone."]);
	await say(session, "Go.");
	await vote(ana, await asked(), "Redis");

	assert.match(
		answersIn(await answerIn(session, "Thanks.")) ?? "",
		/^Answers to your questions from Ana:\n- Store: Redis/,
	);

	await say(session, "Ask again.");
	await answerIn(session, "Again.");
	await vote(ben, await asked());
	assert.match(answersIn(await answerIn(session, "Alone.")) ?? "", /^Ben left this to you: /);
});

it("ends a majority vote once more than half agree", async () => {
	const { ana, ben, vic } = await withPeople();
	const session = await sessionWith([asking([STORE], "majority"), "Waiting.", "Thanks."]);
	await say(session, "Go.");
	const request = await asked();
	await vote(ana, request, "Postgres");
	await vote(ben, request, "Redis");
	await vote(ben, request, "Postgres");
	assert.equal(await inboxCount(), 1);
	await vote(vic, request, "Postgres");

	assert.match(
		answersIn(await answerIn(session, "Thanks.")) ?? "",
		/^The vote on your questions:\n- Store: Postgres won\. Votes: Postgres \(Ana, Ben, Vic\)$/,
	);

	assert.equal(await inboxCount(), 0);
});

it("waits for everyone, counts who skips, and names no winner in a tie", async () => {
	const { ana, ben, vic } = await withPeople();
	const session = await sessionWith([asking([STORE], "everyone"), "Waiting.", "Thanks."]);
	await say(session, "Go.");
	const request = await asked();
	await vote(ana, request, "Postgres");
	await vote(ben, request, "Redis");
	await vote(vic, request);
	assert.equal(await inboxCount(), 1);
	await vote(owner, request);

	assert.match(
		answersIn(await answerIn(session, "Thanks.")) ?? "",
		/- Store: a tie, so weigh the votes yourself\. Votes: Postgres \(Ana\); Redis \(Ben\)$/,
	);
});

it("leaves it to the agent when everyone skips the vote", async () => {
	const session = await sessionWith([asking([STORE], "everyone"), "Waiting.", "Thanks."]);
	await say(session, "Go.");
	await vote(owner, await asked());
	assert.match(answersIn(await answerIn(session, "Thanks.")) ?? "", /left this to you: /);
});

async function withPeople() {
	const joined = async (name: string) => person(t, { name, in: [home], role: participant }, context);

	return { ana: await joined("Ana"), ben: await joined("Ben"), vic: await joined("Vic") };
}

/** Answers with one option, or declines without one. */
async function vote(who: PagePerson, request: RequestId, picked?: string): Promise<void> {
	await as(who, async (ctx) => {
		const { answer, decline } = await ctx.get(Request, { request });

		return picked === undefined ? decline?.({}, ctx) : answer?.({ answer: { answers: [{ picked: [picked] }] } }, ctx);
	});
}

function script(code: string): string {
	return callAnswer("codemode", { code });
}

function asking(questions: readonly object[], decide?: "majority" | "everyone"): string {
	return script(`return await tools.pedroklein__ask__tools__ask(${JSON.stringify({ questions, decide })});`);
}

async function sessionWith(answers: readonly string[]): Promise<SessionId> {
	const provider = await testModelProvider(t, { workspace: home, by: owner, script: answers }, context);
	const model = { provider, model: ids.model("faux-1"), thinking: "off" } as const;

	return t.host.root(async (ctx) => {
		const things = await ctx.get(Things, {});
		const by = { kind: "person", person: owner.person } as const;

		const made = await makeWorkspace(
			things,
			SessionWorkspace,
			{ workspace: home, name: "Login", input: { model }, by },
			ctx,
		);

		return sessionOf(made.workspace);
	}, context);
}

async function say(session: SessionId, text: string): Promise<void> {
	await as(owner, async (ctx) => {
		const { feed } = await mainOf(session, ctx);
		await withTicks(feed, "send")?.submit({ parts: [text], whenBusy: "steer", requestId: uuidv7() }, ctx);
	});
}

/** The main conversation's window once the agent said `text`. */
async function answerIn(session: SessionId, text: string): Promise<ConversationView> {
	return as(owner, async (ctx) => {
		const read = withTicks((await mainOf(session, ctx)).feed, "read");
		assert.ok(read);

		const said = (view: unknown): view is ConversationView =>
			(view as ConversationView | null)?.entries.some(
				(entry) => entry.kind === "pi.assistant" && textOf(entry) === text,
			) ?? false;

		const view = await until(read.view, said, within(`"${text}"`, ctx));
		assert.ok(said(view));

		return structuredClone(view);
	});
}

async function mainOf(session: SessionId, ctx: Ctx<PiRoamPrincipal>) {
	const things = await ctx.get(ThingsList, { workspace: session, kind: AgentKind.name, from: "" });
	const [row] = (await until(things.list, (list) => list.rows.length > 0, within("the agent's row", ctx))).rows;
	const thing = row === undefined ? undefined : idOf(AgentKind, row);
	assert.ok(thing);
	const agent = await ctx.get(AgentKind.contract, { workspace: session, thing });
	const conversation = await until(agent.main, (key) => key !== null, within("the main conversation", ctx));
	assert.ok(conversation);

	return { conversation, feed: await ctx.get(AgentConversation, { session, conversation }) };
}

/** The request the owner is asked to answer: waits for it in their Inbox. */
async function asked() {
	return as(owner, async (ctx) => {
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

async function inboxCount(): Promise<number> {
	return as(owner, async (ctx) => (await ctx.get(RequestInbox, {})).count({}, ctx));
}

/** What the agent was told a form came to. */
function answersIn(view: ConversationView): string | undefined {
	const entry = view.entries.findLast(({ kind }) => kind === AnswersEntry.kind);

	return entry === undefined ? undefined : textOf(entry);
}

function toolResults(view: ConversationView): string[] {
	return view.entries.filter(({ kind }) => kind === "pi.tool-result").map((entry) => textOf(entry));
}

function textOf(entry: EntryRecord): string {
	const content = entry.model?.[0]?.content ?? "";

	return typeof content === "string"
		? content
		: content.map((part) => (part.type === "text" ? part.text : "")).join("");
}

async function as<T>(who: PagePerson, fn: (ctx: Ctx<PiRoamPrincipal>) => Promise<T>): Promise<T> {
	return (await t.client(who, context)).root(fn, context);
}
