// The tree as a person meets it in a full page: a branch from under an answer and back, a message sent again from the
// tree on a phone, and what someone sees who may only read.
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { join } from "node:path";
import { afterEach, it } from "node:test";
import { fileURLToPath } from "node:url";
import {
	BACKGROUND_CONTEXT as context,
	sessionOf,
	until,
	uuidv7,
	Workspace,
	type WorkspaceId,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import { makeThing, makeWorkspace, Things } from "@earendil-works/pi-roam/v1/server";
import { SessionControl, SessionDefaultsKind, SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import {
	BROWSER_SKIP,
	DESKTOP,
	ids,
	type OpenedPage,
	openPage,
	owner,
	PHONE,
	Place,
	person,
	SHOTS,
	TEST_MODEL_PROVIDER,
	TEST_PLACES,
	type TestServer,
	targetPath,
	testModelProvider,
} from "@earendil-works/pi-roam/v1/testing";

const ROOT = fileURLToPath(new URL("../", import.meta.url));

type Browser = OpenedPage["browser"];

let page: OpenedPage | undefined;

afterEach(async () => {
	await page?.close(context);
	page = undefined;
});

it("opens from the button beside Send, and from /tree without sending it", { skip: BROWSER_SKIP }, async () => {
	const { browser, server } = await chat();
	await browser.click("[data-tree-open]");
	await reads(browser, "[data-tree]", "2 messages, 1 branch");
	await browser.click('button[aria-label="Close Tree"]');
	await browser.wait(`!document.querySelector("[data-tree]")`);

	await browser.type('[contenteditable="true"]', "/tr");
	await reads(browser, '[role="option"]', "Open the conversation tree");
	await browser.screenshot(join(SHOTS, "tree-slash.png"));
	await browser.call("Input.dispatchKeyEvent", { type: "keyDown", key: "Enter", windowsVirtualKeyCode: 13 });
	await reads(browser, "[data-tree]", "2 messages, 1 branch");
	await browser.wait(`document.querySelector('[contenteditable="true"]').innerText.trim() === ""`);
	await browser.screenshot(join(SHOTS, "tree-opened.png"));
	assert.deepEqual(browser.errors, []);
	assert.deepEqual(server.errors, []);
});

it("branches under an answer, and the arrows lead back", { skip: BROWSER_SKIP }, async () => {
	const { browser, server } = await chat();
	await browser.wait(`document.querySelectorAll("[data-tree-branch]").length === 2`);
	await browser.click("[data-tree-branch]");
	await reads(browser, "[data-tree-new]", "New branch after Postgres or Redis?");
	await say(browser, "Try Redis", "Second answer.");
	await reads(browser, "[data-tree-ways]", "2 of 2");
	await lacks(browser, "Go with Postgres");

	await browser.click('[data-tree-ways] button[aria-label="Previous branch"]');
	await reads(browser, "body", "Go with Postgres");
	await reads(browser, "[data-tree-ways]", "1 of 2");
	await lacks(browser, "Try Redis");
	assert.deepEqual(browser.errors, []);
	assert.deepEqual(server.errors, []);
});

it("puts a message back in the box from the tree on a phone", { skip: BROWSER_SKIP }, async () => {
	const { browser, server } = await chat();
	await openTree(browser);
	await browser.size(PHONE);
	await pick(browser, "Go with Postgres", "before");
	await reads(browser, "[data-tree-new]", "New branch after Postgres or Redis?");
	await reads(browser, '[contenteditable="true"]', "Go with Postgres");
	assert.equal(await browser.evaluate<boolean>("document.documentElement.scrollWidth > innerWidth"), false);

	await browser.click("[data-tree-stay]");
	await browser.wait(`!document.querySelector("[data-tree-new]")`);
	await reads(browser, "body", "Second answer.");
	assert.deepEqual(browser.errors, []);
	assert.deepEqual(server.errors, []);
});

it("finds a message of a branch the chat left, and folds that branch away", { skip: BROWSER_SKIP }, async () => {
	const { browser } = await chat();
	await browser.wait(`document.querySelectorAll("[data-tree-branch]").length === 2`);
	await browser.click("[data-tree-branch]");
	await browser.wait(`document.querySelector("[data-tree-new]")`);
	await say(browser, "Try Redis", "Second answer.");
	await openTree(browser);
	await reads(browser, "[data-tree]", "3 messages, 2 branches");
	await browser.type("[data-tree] input", "with post");
	assert.deepEqual(await rows(browser, 1), ["Go with Postgres"]);
	await browser.evaluate(`document.querySelector("[data-tree] input").select()`);
	await browser.call("Input.dispatchKeyEvent", { type: "keyDown", key: "Backspace", windowsVirtualKeyCode: 8 });
	await browser.type("[data-tree] input", "first ans");
	await reads(browser, "[data-tree-found]", "Pi: First answer.");
	assert.deepEqual(await rows(browser, 1), ["Postgres or Redis?"]);
	await press(browser, "Messages");
	assert.deepEqual(await rows(browser, 0), []);

	await browser.evaluate(`document.querySelector("[data-tree] input").select()`);
	await browser.call("Input.dispatchKeyEvent", { type: "keyDown", key: "Backspace", windowsVirtualKeyCode: 8 });
	assert.deepEqual(await rows(browser, 3), ["Postgres or Redis?", "Go with Postgres", "Try Redis"]);
	await press(browser, "Fold others");
	assert.deepEqual(await rows(browser, 2), ["Postgres or Redis?", "Try Redis"]);
});

it("compares a branch with where the chat stands, and goes there", { skip: BROWSER_SKIP }, async () => {
	const { browser, server } = await chat();
	await browser.wait(`document.querySelectorAll("[data-tree-branch]").length === 2`);
	await browser.click("[data-tree-branch]");
	await browser.wait(`document.querySelector("[data-tree-new]")`);
	await say(browser, "Try Redis", "Second answer.");
	await openTree(browser);
	await pick(browser, "Go with Postgres", "compare");
	await reads(browser, "[data-tree-compare]", "They part after Postgres or Redis?");
	await reads(browser, '[data-tree-column][data-here="true"]', "Try Redis You are here message 1");
	const other = '[data-tree-column][data-here="false"]';
	await reads(browser, other, "Go with Postgres message 1");
	await reads(browser, other, "What it did First answer.");
	await reads(browser, other, "Written by faux-1");
	await press(browser, "Go on from this one");
	await browser.wait(`!document.querySelector("[data-tree-compare]")`);
	await reads(browser, '[data-here="true"]', "Go with Postgres");
	assert.deepEqual(browser.errors, []);
	assert.deepEqual(server.errors, []);
});

it("hides a branch, and brings it back", { skip: BROWSER_SKIP }, async () => {
	const { browser, server } = await chat();
	await browser.wait(`document.querySelectorAll("[data-tree-branch]").length === 2`);
	await browser.click("[data-tree-branch]");
	await browser.wait(`document.querySelector("[data-tree-new]")`);
	await say(browser, "Try Redis", "Second answer.");
	await openTree(browser);
	await pick(browser, "Go with Postgres", "hide");
	assert.deepEqual(await rows(browser, 2), ["Postgres or Redis?", "Try Redis"]);
	await reads(browser, "[data-tree-hidden]", "1 hidden branch");
	await browser.wait(`!document.querySelector("[data-tree-ways]")`);
	await press(browser, "Show");
	await reads(browser, "[data-tree-hidden]", "Go with Postgres 1 message, hidden");
	await press(browser, "Bring back");
	assert.equal((await rows(browser, 3)).length, 3);
	assert.deepEqual(browser.errors, []);
	assert.deepEqual(server.errors, []);
});

it("opens a chat longer than a page may send at once as a new session", { skip: BROWSER_SKIP }, async () => {
	const long = Array.from({ length: 13 }, () => randomBytes(75_000).toString("base64"));
	const { browser, server } = await chat(undefined, ["Postgres or Redis?", ...long, "Go with Postgres"]);
	const before = await browser.evaluate<string>("location.pathname");
	await openTree(browser);
	await pick(browser, "Go with Postgres", "session");
	await press(browser, "Open session");

	await browser.wait(
		`!document.querySelector("[data-tree-form]") && !location.pathname.startsWith(${JSON.stringify(before)})`,
	);

	await reads(browser, "body", "Second answer.");
	assert.deepEqual(browser.errors, []);
	assert.deepEqual(server.errors, []);
});

it("keeps the copy of a private session private", { skip: BROWSER_SKIP }, async () => {
	const { browser, server } = await chat();
	const boss = await server.client(await owner(server, context), context);
	const source = await shownWorkspace(browser);

	await boss.root(async (ctx) => {
		await withTicks(await ctx.get(Workspace, { workspace: source }), "share")?.setPrivate({ private: true }, ctx);
	}, context);

	await openTree(browser);
	await pick(browser, "Go with Postgres", "session");
	await press(browser, "Open session");
	await browser.wait(`!location.pathname.includes(${JSON.stringify(source)})`);
	const copy = await shownWorkspace(browser);

	const info = await boss.root(async (ctx) => {
		const held = withTicks(await ctx.get(Workspace, { workspace: copy }), "present");
		assert.ok(held !== undefined);

		return until(held.info, (now) => now.name === "Go with Postgres", ctx);
	}, context);

	assert.equal(info.present && info.private, true);
	assert.deepEqual(browser.errors, []);
	assert.deepEqual(server.errors, []);
});

it("says why no session opens for someone who may only edit this one", { skip: BROWSER_SKIP }, async () => {
	const { browser, server, as } = await chat("Ada");
	await letEdit(server, await shownWorkspace(browser), as);
	await openTree(browser);
	await pick(browser, "Go with Postgres", "session");
	await reads(browser, "[data-tree-form]", "You can't start sessions in this project.");
	assert.deepEqual(browser.errors, []);
	assert.deepEqual(server.errors, []);
});

it("shows the tree to someone who may only read, with nothing to press", { skip: BROWSER_SKIP }, async () => {
	const { browser, server } = await chat("Ada");
	await openTree(browser);
	await reads(browser, "[data-tree]", "2 messages, 1 branch");

	assert.equal(
		await browser.evaluate<number>(
			`document.querySelectorAll("button[data-tree-row], [data-tree-branch], [data-tree-ways]").length`,
		),
		0,
	);

	assert.deepEqual(browser.errors, []);
	assert.deepEqual(server.errors, []);
});

/** A page on a session that heard `sent`, signed in as its owner or as `reader`, who may only read it. */
async function chat(reader?: string, sent = ["Postgres or Redis?", "Go with Postgres"]): Promise<OpenedPage> {
	const as = async (server: TestServer) =>
		reader === undefined ? owner(server, context) : person(server, { name: reader }, context);

	const opened = await openPage({ plugins: [ROOT, TEST_MODEL_PROVIDER, TEST_PLACES], as, viewport: DESKTOP }, context);

	page = opened;
	const { browser, server } = opened;
	const boss = await owner(server, context);
	const by = { kind: "person", person: boss.person } as const;

	const { pi, home } = await server.host.root(async (ctx) => {
		const things = await ctx.get(Things, {});
		const root = await things.pi({}, ctx);
		const made = await makeWorkspace(things, Place, { workspace: root, name: "Shop", input: {}, by }, ctx);

		return { pi: root, home: made.workspace };
	}, context);

	const provider = await testModelProvider(
		server,
		{ workspace: home, by: boss, script: ["First answer.", "Second answer.", "Third answer."] },
		context,
	);

	const session = await server.host.root(async (ctx) => {
		const things = await ctx.get(Things, {});
		const model = { provider, model: ids.model("faux-1"), thinking: "off" } as const;
		const defaults = { model, location: null, shared: true, opensWith: null };
		await makeThing(things, SessionDefaultsKind, { workspace: home, name: "Defaults", input: { defaults }, by }, ctx);
		const at = { workspace: home, name: "Login sessions", input: {}, by };

		return sessionOf((await makeWorkspace(things, SessionWorkspace, at, ctx)).workspace);
	}, context);

	if (reader !== undefined) {
		await (await server.client(boss, context)).root(async (ctx) => {
			const share = withTicks(await ctx.get(Workspace, { workspace: home }), "share");
			await share?.setRole({ party: { kind: "person", person: opened.as.person }, role: "viewer" }, ctx);
		}, context);
	}

	for (const text of sent) {
		await server.host.root(async (ctx) => {
			await (await ctx.get(SessionControl, { session })).send(
				{ text, author: { ...by, name: boss.name }, requestId: uuidv7() },
				ctx,
			);
		}, context);
	}

	await opened.open(targetPath([pi, home, session], { kind: "workspace", workspace: session }));
	await reads(browser, "body", "Second answer.");

	return opened;
}

async function say(browser: Browser, text: string, answer: string): Promise<void> {
	await browser.wait(`document.querySelector('[contenteditable="true"]')`);
	await browser.type('[contenteditable="true"]', text);
	await browser.click('button[aria-label="Send"]');
	await reads(browser, "body", text);
	await reads(browser, "body", answer);
}

const shownWorkspace = async (browser: Browser): Promise<WorkspaceId> =>
	(await browser.evaluate<string>("location.pathname")).split("/").at(-1) as WorkspaceId;

async function letEdit(server: TestServer, workspace: WorkspaceId, as: OpenedPage["as"]): Promise<void> {
	await (await server.client(await owner(server, context), context)).root(async (ctx) => {
		const share = withTicks(await ctx.get(Workspace, { workspace }), "share");
		await share?.setRole({ party: { kind: "person", person: as.person }, role: "editor" }, ctx);
	}, context);
}

async function openTree(browser: Browser): Promise<void> {
	await browser.click('button[aria-label="Add a view"]');
	await press(browser, "Tree");
	await browser.wait(`document.querySelector("[data-tree-row]")`);
}

async function pick(browser: Browser, said: string, act: string): Promise<void> {
	const row = `[...document.querySelectorAll("[data-tree-row]")].find((e) => e.innerText.includes(${JSON.stringify(said)}))`;
	await browser.wait(row);
	await browser.evaluate(`${row}.click()`);
	await browser.click(`[data-tree-act="${act}"]`);
}

/** What the tree's messages say, once there are `count`. */
async function rows(browser: Browser, count: number): Promise<string[]> {
	await browser.wait(`document.querySelectorAll("[data-tree-row]").length === ${String(count)}`);

	return browser.evaluate<string[]>(
		`[...document.querySelectorAll("[data-tree-row]")].map((e) => e.innerText.split("\\n")[0])`,
	);
}

async function reads(browser: Browser, selector: string, text: string): Promise<void> {
	await browser.wait(
		`[...document.querySelectorAll(${JSON.stringify(selector)})].some((e) => e.innerText.replace(/\\s+/g, " ").includes(${JSON.stringify(text)}))`,
	);
}

const lacks = async (browser: Browser, text: string): Promise<unknown> =>
	browser.wait(`!document.body.innerText.includes(${JSON.stringify(text)})`);

async function press(browser: Browser, label: string): Promise<void> {
	const found = `[...document.querySelectorAll("button, [role=menuitem]")].find((e) => e.checkVisibility() && !e.matches(":disabled, [aria-disabled=true]") && e.innerText.trim() === ${JSON.stringify(label)})`;
	await browser.wait(found);
	await browser.evaluate(`${found}.click()`);
}
