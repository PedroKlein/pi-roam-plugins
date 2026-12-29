// Explain on a session's worker with a scripted model: what the model is asked with, and that nothing of it stays in the
// conversation.
import assert from "node:assert/strict";
import { afterEach, beforeEach, it } from "node:test";
import { fileURLToPath } from "node:url";
import { BACKGROUND_CONTEXT as context, withTicks } from "@earendil-works/pi-roam/v1";
import { conversationKey } from "@earendil-works/pi-roam/v1/harness";
import {
	TEST_MODEL_PROVIDER,
	type TestHarness,
	type TestServer,
	testHarness,
	testServer,
} from "@earendil-works/pi-roam/v1/testing";
import {
	type ConversationId,
	fauxAssistantMessage,
	fauxText,
	fauxThinking,
	fauxToolCall,
} from "@earendil-works/pi-roam/v1/worker";
import { Explain, type ExplainArgs, type Explained } from "../contract.ts";

const ROOT = fileURLToPath(new URL("../", import.meta.url));

const QUESTION: ExplainArgs["question"] = {
	label: "Store",
	prompt: "Where should sessions live?",
	type: "single",
	options: [
		{ label: "Postgres", description: "One more table.", picture: { diagram: "flowchart LR; Shop --> Postgres" } },
		{ label: "Redis" },
	],
};

let t: TestServer;
let h: TestHarness;
let conversation: ConversationId;

beforeEach(async () => {
	t = await testServer({ plugins: [ROOT, TEST_MODEL_PROVIDER], bases: "installed" }, context);
	h = await testHarness(t, { plugins: [ROOT] }, context);

	h.respond([
		fauxAssistantMessage(
			[fauxThinking("secret reasoning"), fauxToolCall("codemode", { code: 'return "tool output";' })],
			{ stopReason: "toolUse" },
		),
		fauxAssistantMessage([fauxText("Logins need a store.")]),
	]);

	const { conversationId } = await h.ask("Build the login page.", context);
	conversation = conversationId;
});

afterEach(async () => {
	try {
		await h.close(context);
	} finally {
		await t.close(context);
	}
});

it("asks the session's model with what was said, and keeps out of the conversation", async () => {
	let sent = "";

	h.respond([
		(request) => {
			sent = JSON.stringify(request.messages);

			return fauxAssistantMessage([fauxText("Where logins are kept.")]);
		},
	]);

	const before = await said();

	const explained = await explain({
		conversation: conversationKey(conversation),
		question: QUESTION,
		option: "Redis",
		turns: [{ ask: "", answer: "A fast store." }],
		ask: "Is it a new service?",
	});

	assert.deepEqual(explained, { text: "Where logins are kept." });

	for (const part of [
		"Build the login page.",
		"Logins need a store.",
		"The option: Redis.",
		"Is it a new service?",
		"Shop --> Postgres",
	]) {
		assert.ok(sent.includes(part), `${part} in ${sent}`);
	}

	assert.doesNotMatch(sent, /secret reasoning|tool output/);
	assert.deepEqual(await said(), before);
});

it("says why when the model fails", async () => {
	h.respond([fauxAssistantMessage([], { stopReason: "error", errorMessage: "Out of credit" })]);

	assert.deepEqual(await explain({ conversation: conversationKey(conversation), question: QUESTION, turns: [] }), {
		error: "Out of credit",
	});
});

async function explain(args: ExplainArgs): Promise<Explained> {
	return h.host.root(async (ctx) => {
		const held = withTicks(await ctx.get(Explain, { session: h.session }), "send");
		assert.ok(held);

		return held.explain(args, ctx);
	}, context);
}

async function said() {
	const open = await h.harness(context);
	const main = await open.durable.conversation(conversation, context);

	return (await main?.context(context))?.messages;
}
