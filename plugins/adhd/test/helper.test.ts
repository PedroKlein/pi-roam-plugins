// What a session's model does for a person: it finds where a thought belongs, and tells what they missed.
import assert from "node:assert/strict";
import { afterEach, beforeEach, it } from "node:test";
import { fileURLToPath } from "node:url";
import { BACKGROUND_CONTEXT as context, type EpochMs, epochNow, withTicks } from "@earendil-works/pi-roam/v1";
import {
	owner,
	TEST_MODEL_PROVIDER,
	type TestHarness,
	type TestServer,
	testHarness,
	testServer,
} from "@earendil-works/pi-roam/v1/testing";
import { fauxAssistantMessage, fauxText, type Message } from "@earendil-works/pi-roam/v1/worker";
import { Helper } from "../contract.ts";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const FRIDAY = "2026-01-30";

let t: TestServer;
let h: TestHarness;
let asked: string;

beforeEach(async () => {
	t = await testServer({ plugins: [ROOT, TEST_MODEL_PROVIDER], bases: "installed" }, context);
	h = await testHarness(t, { plugins: [ROOT], settings: "agent thing" }, context);
	h.respond([fauxAssistantMessage([fauxText("They go to Postgres.")])]);
	await h.ask("Where do login sessions go?", context);
});

afterEach(async () => {
	try {
		await h.close(context);
	} finally {
		await t.close(context);
	}
});

it("files a thought with its day, and knows the days", async () => {
	answer("TODO 2026-02-02");
	assert.deepEqual(await sort("monday: ask Rui"), { drawer: "todo", day: "2026-02-02" });
	assert.match(asked, /2026-02-02 Monday/);
	assert.match(asked, /2026-01-30 Friday \(today\)/);
	assert.match(asked, /They go to Postgres\./);
	assert.match(asked, /<thought>\nmonday: ask Rui\n<\/thought>/);
});

for (const [said, drawer] of [
	["TODO", "todo"],
	["MESSAGE", "message"],
	["REMEMBER", "remember"],
	["UNSURE", "unsorted"],
	["TODO 2026-01-01", "todo"],
	["I would put this under things to do.", "unsorted"],
] as const) {
	it(`takes "${said}" as ${drawer} without a day`, async () => {
		answer(said);
		assert.deepEqual(await sort("renew the certificate"), { drawer, day: null });
	});
}

it("tells what happened after they left", async () => {
	const left = epochNow();
	h.respond([fauxAssistantMessage([fauxText("All 42 tests pass. Every hour or every day?")])]);
	await h.ask("Go on.", context);
	answer("WANTED: Sessions that survive.\nSINCE: All tests pass.\nWAITS: Every hour or every day?");

	assert.deepEqual(await recap(left), {
		wanted: "Sessions that survive.",
		since: "All tests pass.",
		waits: "Every hour or every day?",
	});

	const [before, after] = asked.split("</before_they_left>");
	assert.match(before ?? "", /They go to Postgres\./);
	assert.doesNotMatch(before ?? "", /42 tests/);
	assert.match(after ?? "", /42 tests/);
});

it("tells where the session stands", async () => {
	answer("WANTED: Sessions that survive a restart.\nSTANDS: They go to Postgres. Pi asks how long to keep them.");

	assert.deepEqual(await stand(), {
		wanted: "Sessions that survive a restart.",
		stands: "They go to Postgres. Pi asks how long to keep them.",
	});

	assert.match(asked, /Where do login sessions go\?/);
	assert.match(asked, /They go to Postgres\./);

	assert.match(asked, /LANGUAGE: the language of the person's own messages/);

	answer("I can't tell.");
	assert.equal(await stand(), null);
});

it("gives up on a note that never comes, and tries once more", async (test) => {
	const timeout = AbortSignal.timeout.bind(AbortSignal);
	test.mock.method(AbortSignal, "timeout", () => timeout(50));
	h.respond([async () => new Promise<never>(() => undefined)]);
	answer("LANGUAGE: English\nWANTED: Sessions that survive a restart.\nSTANDS: They go to Postgres.");
	assert.equal((await stand())?.stands, "They go to Postgres.");
});

it("tells of nothing that waits, and nothing at all when the model says something else", async () => {
	answer("WANTED: Sessions that survive.\nSINCE: All tests pass.\nWAITS: NOTHING");
	assert.equal((await recap(epochNow()))?.waits, null);
	answer("You were moving sessions.");
	assert.equal(await recap(epochNow()), null);
});

function answer(text: string): void {
	h.respond([
		({ messages }: { readonly messages: readonly Message[] }) => {
			asked = JSON.stringify(messages).replaceAll("\\n", "\n");

			return fauxAssistantMessage([fauxText(text)]);
		},
	]);
}

async function sort(text: string) {
	return as(async (helper, ctx) => helper.sort({ text, today: FRIDAY }, ctx));
}

async function recap(left: EpochMs) {
	return as(async (helper, ctx) => helper.recap({ left }, ctx));
}

async function stand() {
	return as(async (helper, ctx) => helper.stand({}, ctx));
}

async function as<T>(
	fn: (
		helper: NonNullable<Awaited<ReturnType<typeof held>>>,
		ctx: Parameters<Parameters<typeof h.host.root>[0]>[0],
	) => Promise<T>,
): Promise<T> {
	const principal = await owner(t, context);

	return h.host.root(
		async (ctx) => {
			const helper = await held(ctx);
			assert.ok(helper);

			return fn(helper, ctx);
		},
		context,
		{ principal },
	);
}

async function held(ctx: Parameters<Parameters<typeof h.host.root>[0]>[0]) {
	return withTicks(await ctx.get(Helper, { session: h.session }), "send");
}
