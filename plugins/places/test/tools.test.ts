import assert from "node:assert/strict";
import { afterEach, beforeEach, it } from "node:test";
import { fileURLToPath } from "node:url";
import { BACKGROUND_CONTEXT as context } from "@earendil-works/pi-roam/v1";
import {
	TEST_MODEL_PROVIDER,
	type TestHarness,
	type TestServer,
	testHarness,
	testServer,
} from "@earendil-works/pi-roam/v1/testing";
import { fauxAssistantMessage, fauxText, fauxToolCall } from "@earendil-works/pi-roam/v1/worker";

const ROOT = fileURLToPath(new URL("../", import.meta.url));

let t: TestServer;
let h: TestHarness;

beforeEach(async () => {
	t = await testServer({ plugins: [ROOT, TEST_MODEL_PROVIDER], bases: "installed" }, context);
	h = await testHarness(t, { plugins: [ROOT] }, context);
});

afterEach(async () => {
	try {
		await h.close(context);
	} finally {
		await t.close(context);
	}
});

it("offers every switched tool while its switch is on", async () => {
	h.respond([
		fauxAssistantMessage([fauxToolCall("codemode", { code: 'return await api("pedroklein__places__tools");' })], {
			stopReason: "toolUse",
		}),
		fauxAssistantMessage([fauxText("Listed.")]),
	]);

	assert.equal((await h.ask("List the places tools.", context)).status, "done");
	const listed = h.results()[0]?.text ?? "";

	for (const name of ["search", "read", "remember", "track", "untrack"]) {
		assert.ok(listed.includes(`pedroklein__places__tools__${name}(`), `${name} in:\n${listed}`);
	}
});
