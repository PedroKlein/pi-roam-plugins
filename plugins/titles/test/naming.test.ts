// When a session is named, on its worker with a scripted model: after Pi named it by its first message, and never over a
// name someone chose.
import assert from "node:assert/strict";
import { afterEach, beforeEach, it } from "node:test";
import { fileURLToPath } from "node:url";
import { BACKGROUND_CONTEXT as context, until, Workspace, withTicks } from "@earendil-works/pi-roam/v1";
import {
	TEST_MODEL_PROVIDER,
	type TestHarness,
	type TestServer,
	testHarness,
	testServer,
} from "@earendil-works/pi-roam/v1/testing";
import { fauxAssistantMessage, fauxText } from "@earendil-works/pi-roam/v1/worker";

const ROOT = fileURLToPath(new URL("../", import.meta.url));

let t: TestServer;
let h: TestHarness;
let titleRequests: string[];
let titled: (request: string) => string | Promise<string>;

beforeEach(async () => {
	t = await testServer({ plugins: [ROOT, TEST_MODEL_PROVIDER], bases: "installed" }, context);
	h = await testHarness(t, { plugins: [ROOT] }, context);
	titleRequests = [];

	h.respond(
		Array.from({ length: 8 }, () => async (request) => {
			const sent = JSON.stringify(request);
			const isForTitle = sent.includes("You name chat sessions");

			if (isForTitle) {
				titleRequests.push(sent);
			}

			return fauxAssistantMessage([fauxText(isForTitle ? await titled(sent) : "The cache was stale.")]);
		}),
	);
});

afterEach(async () => {
	try {
		await h.close(context);
	} finally {
		await t.close(context);
	}
});

it("gives a title from what was said, without a word of it in the conversation", async () => {
	titled = () => "Fix stale cache";
	const { conversationId } = await h.ask("Why is it slow?", context);
	await rename("Why is it slow?");
	await named("Fix stale cache");
	assert.match(titleRequests[0] ?? "", /Why is it slow\?/);

	const main = await (await h.harness(context)).durable.conversation(conversationId, context);
	assert.doesNotMatch(JSON.stringify((await main?.context(context))?.messages), /Fix stale cache|You name chat/);
});

it("leaves a name someone chose, before the title or while it is written", async () => {
	titled = async () => {
		await rename("Payments");

		return "Fix stale cache";
	};

	await h.ask("Why is it slow?", context);
	assert.equal(titleRequests.length, 0);
	await rename("Why is it slow?");
	await named("Payments");
	await h.ask("And now?", context);
	assert.equal(await name(), "Payments");
	assert.equal(titleRequests.length, 1);
});

async function rename(to: string): Promise<void> {
	await t.host.root(async (ctx) => {
		await withTicks(await ctx.get(Workspace, { workspace: h.session }), "rename")?.setName({ name: to }, ctx);
	}, context);
}

async function named(wanted: string): Promise<void> {
	await t.host.root(async (ctx) => {
		const { info } = await ctx.get(Workspace, { workspace: h.session });
		await until(info, (now) => now.name === wanted, ctx);
	}, context);
}

async function name(): Promise<string> {
	return t.host.root(async (ctx) => (await ctx.get(Workspace, { workspace: h.session })).info.value.name, context);
}
