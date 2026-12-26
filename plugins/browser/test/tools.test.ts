import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { afterEach, beforeEach, it } from "node:test";
import { fileURLToPath } from "node:url";
import { BACKGROUND_CONTEXT as context, type SessionId } from "@earendil-works/pi-roam/v1";
import { type MachineId, ThisDevice } from "@earendil-works/pi-roam/v1/environments";
import { OneThing } from "@earendil-works/pi-roam/v1/server";
import {
	builtInPlugin,
	ids,
	owner,
	TEST_MODEL_PROVIDER,
	type TestHarness,
	type TestServer,
	testHarness,
	testServer,
} from "@earendil-works/pi-roam/v1/testing";
import { fauxAssistantMessage, fauxText, fauxToolCall } from "@earendil-works/pi-roam/v1/worker";

import { BrowserView } from "../contract.ts";

const ROOT = fileURLToPath(new URL("../", import.meta.url));

const PAGE =
	"data:text/html,<title>Form</title><h1>Sign up</h1>" +
	"<input placeholder=Name oninput=\"document.querySelector('p').textContent='Hi '+this.value\"><p></p>";

const ASKS =
	"data:text/html,<button onclick=\"document.querySelector('p').textContent='Hi '+prompt('Your name?')\">Ask</button><p></p>";

const NO_AGENT_BROWSER = installed() ? false : "agent-browser isn't installed";

let t: TestServer | undefined;
let h: TestHarness | undefined;

beforeEach(async () => {
	if (NO_AGENT_BROWSER !== false) {
		return;
	}

	t = await testServer({ plugins: [ROOT, TEST_MODEL_PROVIDER], bases: "installed" }, context);

	const machine = await t.host.root(
		async (ctx) => (await ctx.get(OneThing, { kind: ThisDevice.name })).thing.value as MachineId,
		context,
	);

	h = await testHarness(
		t,
		{ plugins: [ROOT, builtInPlugin("environments")], location: { machine, folder: ids.folder(t.home) } },
		context,
	);
});

afterEach(async () => {
	try {
		await script('await tools.pedroklein__browser__tools__close({}); return "closed";').catch(() => undefined);
		await h?.close(context);
	} finally {
		await t?.close(context);
	}
});

it(
	"opens a page, fills a field by its ref, reads the page and takes a screenshot",
	{ skip: NO_AGENT_BROWSER },
	async () => {
		const answer = await script(`
		const b = tools.pedroklein__browser__tools;
		const opened = await b.open({ url: ${JSON.stringify(PAGE)} });
		const { snapshot } = await b.snapshot({});
		const ref = "@" + /textbox "Name" \\[ref=(e\\d+)\\]/.exec(snapshot)[1];
		await b.fill({ target: ref, text: "Ann" });
		await b.wait({ text: "Hi Ann" });
		const { content } = await b.read({});
		const shot = await b.screenshot({});
		return { title: opened.title, snapshot, content, path: shot.path, mime: shot.image.mimeType, bytes: shot.image.data.length };
	`);

		assert.equal(answer["title"], "Form");
		assert.match(String(answer["snapshot"]), /textbox "Name"/);
		assert.match(String(answer["content"]), /Hi Ann/);
		assert.match(String(answer["path"]), /browser-\d+\.png$/);
		assert.equal(answer["mime"], "image/png");
		assert.ok(Number(answer["bytes"]) > 100);
	},
);

it("answers agent-browser's error when a ref doesn't exist", { skip: NO_AGENT_BROWSER }, async () => {
	const answer = await script(`
		await tools.pedroklein__browser__tools__open({ url: ${JSON.stringify(PAGE)} });
		try {
			await tools.pedroklein__browser__tools__click({ target: "@e99" });
			return { error: null };
		} catch (error) {
			return { error: String(error) };
		}
	`);

	assert.match(String(answer["error"]), /Unknown ref: e99/);
});

it("tells of a dialog in the way, and answers it", { skip: NO_AGENT_BROWSER }, async () => {
	const answer = await script(`
		const b = tools.pedroklein__browser__tools;
		await b.open({ url: ${JSON.stringify(ASKS)} });
		const { warning } = await b.click({ target: "button" });
		const asked = await b.dialog({});
		const after = await b.dialog({ accept: true, text: "-Ann" });
		const { content } = await b.read({});
		return { warning, asked, after, content };
	`);

	assert.match(String(answer["warning"]), /Your name\?/);
	assert.deepEqual(answer["asked"], { open: true, message: "Your name?" });
	assert.deepEqual(answer["after"], { open: false });
	assert.match(String(answer["content"]), /Hi -Ann/);
});

it(
	"waits while a person drives the browser, and goes on once they hand it back",
	{ skip: NO_AGENT_BROWSER },
	async () => {
		assert.ok(t && h);
		const session = h.workspace as SessionId;
		const link = await t.client(await owner(t, context), context);

		const driver = await link.root(async (ctx) => {
			const view = await ctx.get(BrowserView, { session });
			await view.take({}, ctx);

			return view.driver.value;
		}, context);

		assert.notEqual(driver, null);

		let done = false;

		const browsing = script(
			`return await tools.pedroklein__browser__tools__open({ url: ${JSON.stringify(PAGE)} });`,
		).then((answer) => {
			done = true;

			return answer;
		});

		await new Promise((resolve) => setTimeout(resolve, 1500));
		assert.equal(done, false);

		await link.root(async (ctx) => (await ctx.get(BrowserView, { session })).handBack({}, ctx), context);
		assert.equal((await browsing)["title"], "Form");
	},
);

/** Runs `code` as the agent's one script; what it returned. */
async function script(code: string): Promise<Record<string, unknown>> {
	assert.ok(h);

	h.respond([
		fauxAssistantMessage([fauxToolCall("codemode", { code })], { stopReason: "toolUse" }),
		fauxAssistantMessage([fauxText("Done.")]),
	]);

	assert.equal((await h.ask("Browse.", context)).status, "done");
	const text = h.results().at(-1)?.text ?? "";

	return JSON.parse(text.slice(text.indexOf("{"))) as Record<string, unknown>;
}

function installed(): boolean {
	try {
		execFileSync("agent-browser", ["--version"], { stdio: "ignore" });

		return true;
	} catch {
		return false;
	}
}
