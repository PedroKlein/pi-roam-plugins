// Side chats on a session's worker with a scripted model: what they know, which tools they get, and that the main chat
// never hears of them.
import assert from "node:assert/strict";
import { afterEach, beforeEach, it } from "node:test";
import { setTimeout } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import {
	type Ctx,
	BACKGROUND_CONTEXT as context,
	idOf,
	type PiRoamPrincipal,
	ThingsList,
	until,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import { type ConversationKey, conversationId, conversationKey } from "@earendil-works/pi-roam/v1/harness";
import { AgentKind } from "@earendil-works/pi-roam/v1/sessions";
import {
	owner,
	type PagePerson,
	person,
	TEST_MODEL_PROVIDER,
	type TestHarness,
	type TestServer,
	testHarness,
	testServer,
	within,
} from "@earendil-works/pi-roam/v1/testing";
import {
	type AssistantMessage,
	type ConversationId,
	fauxAssistantMessage,
	fauxText,
	type Message,
} from "@earendil-works/pi-roam/v1/worker";
import { type Ask, type SideChat, SideChats } from "../contract.ts";

const ROOT = fileURLToPath(new URL("../", import.meta.url));

const FROM_CHAT: Ask["to"] = { startWith: "chat" };

let t: TestServer;
let h: TestHarness;
let main: ConversationId;
let ana: PagePerson;

beforeEach(async () => {
	t = await testServer({ plugins: [ROOT, TEST_MODEL_PROVIDER], bases: "installed" }, context);
	h = await testHarness(t, { plugins: [ROOT], settings: "agent thing" }, context);
	ana = await owner(t, context);
	h.respond([says("Sessions go to Postgres.")]);
	({ conversationId: main } = await h.ask("Move the sessions out of memory.", context));
});

afterEach(async () => {
	try {
		await h.close(context);
	} finally {
		await t.close(context);
	}
});

it("knows the main chat, which never hears of it", async () => {
	const before = await saidInMain();
	const { heard, step } = listening("You already run Postgres.");
	h.respond([step]);

	const conversation = await ask(FROM_CHAT, "Why Postgres?");
	const chat = await answered(conversation);

	assert.match(heard(), /Move the sessions out of memory\./);
	assert.match(heard(), /Sessions go to Postgres\./);
	assert.match(heard(), /Why Postgres\?/);
	assert.equal(chat.question, "Why Postgres?");
	assert.deepEqual(await saidInMain(), before);
});

it("hears before each question what the main chat did since the last one, and what it does now", async () => {
	h.respond([says("You already run Postgres.")]);
	const conversation = await ask(FROM_CHAT, "Why Postgres?");
	await answered(conversation);

	h.respond([says("Added an expiry.")]);
	await h.ask("Expire them too.", context);

	const { heard, step } = listening("It added an expiry.");
	const started = Promise.withResolvers<undefined>();
	const working = Promise.withResolvers<AssistantMessage>();

	h.respond([
		async () => {
			started.resolve(undefined);

			return working.promise;
		},
		step,
	]);

	const run = h.ask("Now the tests.", context);
	await started.promise;

	await ask({ conversation }, "What changed?");
	await answered(conversation);
	working.resolve(says("Tests pass."));
	await run;

	const news = heard().split("Why Postgres?")[1] ?? "";
	assert.match(news, /Expire them too\.[\s\S]*Added an expiry\.[\s\S]*Now the tests\./);
	assert.match(news, /The agent at this moment: It is thinking or writing\./);
	assert.doesNotMatch(news, /Move the sessions out of memory/);
});

it("knows nothing of the main chat when it starts with nothing", async () => {
	const { heard, step } = listening("A cookie rule.");
	h.respond([step]);
	await answered(await ask({ startWith: "nothing" }, "What does SameSite do?"));

	assert.doesNotMatch(heard(), /<main_chat>|Postgres/);
});

it("has only tools that read, which the main chat isn't given", async () => {
	const { tools, step } = listening("Nothing to add.");
	h.respond([step]);
	await answered(await ask(FROM_CHAT, "Anything else?"));
	assert.deepEqual(tools(), ["list_files", "search_files"]);

	const own = listening("Done.");
	h.respond([own.step]);
	await h.ask("Go on.", context);
	assert.ok(own.tools().includes("codemode"));
	assert.ok(!own.tools().some((name) => tools().includes(name)));
});

it("goes on with the model settings the main chat has now", async () => {
	h.respond([says("You already run Postgres."), says("Still.")]);
	const conversation = await ask(FROM_CHAT, "Why Postgres?");
	await answered(conversation);

	const { durable } = await h.harness(context);

	const chosen = async (id: ConversationId) =>
		(await (await durable.conversation(id, context))?.agent(context))?.thinkingLevel;

	await h.host.root(
		async (ctx) => {
			const { list } = await ctx.get(ThingsList, { workspace: h.workspace, kind: AgentKind.name, from: "" });
			const [row] = (await until(list, ({ rows }) => rows.length > 0, within("the agent", ctx))).rows;
			assert.ok(row);
			const thing = idOf(AgentKind, row);
			assert.ok(thing);
			const params = { workspace: h.workspace, thing };
			const agent = withTicks(await ctx.get(AgentKind.contract, params), "configure");
			assert.ok(agent);
			const model = await until(agent.model, () => true, ctx);
			assert.ok(model);
			await agent.setModel({ conversation: conversationKey(main), model: { ...model, thinking: "high" } }, ctx);
		},
		context,
		{ principal: ana },
	);

	while ((await chosen(main)) !== "high") {
		await setTimeout(20);
	}

	await ask({ conversation }, "Sure?");
	await answered(conversation);

	assert.equal(await chosen(conversationId(conversation)), "high");
});

it("tells of a new answer until its person has seen it", async () => {
	h.respond([says("You already run Postgres.")]);
	const conversation = await ask(FROM_CHAT, "Why Postgres?");
	const chat = await answered(conversation);
	assert.equal(chat.seen, null);

	await as(ana, async (chats, ctx) => chats.see({ conversation }, ctx));

	assert.deepEqual(
		(await mine(ana)).map(({ seen, answeredAt }) => seen === answeredAt),
		[true],
	);
});

it("is its person's own", async () => {
	const ben = await person(t, { name: "Ben", in: [h.workspace] }, context);
	h.respond([says("You already run Postgres.")]);
	const conversation = await ask(FROM_CHAT, "Why Postgres?");
	await answered(conversation);

	assert.deepEqual(await mine(ben), []);
	await assert.rejects(ask({ conversation }, "And Redis?", ben), /no such side chat of yours/);
});

it("writes the brief for a new session, and keeps it out of the side chat", async () => {
	h.respond([says("Index the expiry column.")]);
	const conversation = await ask(FROM_CHAT, "What if we grow?");
	await answered(conversation);

	const { heard, step } = listening("Add an index on sessions.expires_at.");
	h.respond([step]);

	const brief = await as(ana, async (chats, ctx) =>
		chats.brief({ conversation, answer: "Index the expiry column." }, ctx),
	);

	assert.deepEqual(brief, { text: "Add an index on sessions.expires_at." });
	assert.match(heard(), /Move the sessions out of memory\./);

	const next = listening("Yes.");
	h.respond([next.step]);
	await ask({ conversation }, "Sure?");
	await answered(conversation);
	assert.doesNotMatch(next.heard(), /sessions\.expires_at/);
});

it("sums the side chat up, and keeps the summary out of it", async () => {
	h.respond([says("Index the expiry column.")]);
	const conversation = await ask(FROM_CHAT, "What if we grow?");
	await answered(conversation);

	const { heard, step } = listening("The expiry column needs an index.");
	h.respond([step]);
	const summary = await as(ana, async (chats, ctx) => chats.summary({ conversation }, ctx));

	assert.deepEqual(summary, { text: "The expiry column needs an index." });
	assert.match(heard(), /What if we grow\?[\s\S]*Index the expiry column\./);

	const next = listening("Yes.");
	h.respond([next.step]);
	await ask({ conversation }, "Sure?");
	await answered(conversation);
	assert.doesNotMatch(next.heard(), /needs an index/);
});

it("is gone once forgotten", async () => {
	h.respond([says("You already run Postgres.")]);
	const conversation = await ask(FROM_CHAT, "Why Postgres?");
	await answered(conversation);
	await as(ana, async (chats, ctx) => chats.forget({ conversation }, ctx));

	assert.deepEqual(await mine(ana), []);
});

function says(text: string): AssistantMessage {
	return fauxAssistantMessage([fauxText(text)]);
}

/** A step that answers `text`, and what the model was asked with. */
function listening(text: string) {
	let asked: readonly Message[] = [];

	return {
		step: ({ messages }: { readonly messages: readonly Message[] }) => {
			asked = [...messages];

			return says(text);
		},
		heard: () => asked.map((message) => (message.role === "system" ? "" : wordsOf(message.content))).join("\n"),
		tools: () =>
			asked.flatMap((message) =>
				message.role === "system" ? (message.toolsAdded ?? []).map(({ name }) => name) : [],
			),
	};
}

function wordsOf(content: string | readonly { readonly type: string }[]): string {
	return typeof content === "string"
		? content
		: content.map((part) => ("text" in part && typeof part.text === "string" ? part.text : "")).join("\n");
}

async function saidInMain() {
	const conversation = await (await h.harness(context)).durable.conversation(main, context);

	return (await conversation?.context(context))?.messages;
}

type Chats = NonNullable<ReturnType<typeof sendIn>>;

async function sideChats(ctx: Ctx<PiRoamPrincipal>) {
	return ctx.get(SideChats, { session: h.session });
}

function sendIn(chats: Awaited<ReturnType<typeof sideChats>>) {
	return withTicks(chats, "send");
}

async function as<T>(who: PagePerson, fn: (chats: Chats, ctx: Ctx<PiRoamPrincipal>) => Promise<T>): Promise<T> {
	return h.host.root(
		async (ctx) => {
			const chats = sendIn(await sideChats(ctx));
			assert.ok(chats);

			return fn(chats, ctx);
		},
		context,
		{ principal: who },
	);
}

async function ask(to: Ask["to"], question: string, who = ana): Promise<ConversationKey> {
	return as(who, async (chats, ctx) => {
		const how = { whenBusy: "followUp", requestId: crypto.randomUUID() } as const;

		return (await chats.ask({ to, parts: [question], ...how }, ctx)).conversation;
	});
}

async function mine(who: PagePerson): Promise<readonly SideChat[]> {
	return as(who, async (chats, ctx) => until(chats.chats, () => true, ctx));
}

/** The side chat once it answered what it was asked last. */
async function answered(conversation: ConversationKey): Promise<SideChat> {
	const chats = await as(ana, async (held, ctx) =>
		until(
			held.chats,
			(all) => all.some((each) => each.conversation === conversation && (each.answeredAt ?? 0) >= each.askedAt),
			within("the side chat's answer", ctx),
		),
	);

	const found = chats.find((each) => each.conversation === conversation);
	assert.ok(found);

	return found;
}
