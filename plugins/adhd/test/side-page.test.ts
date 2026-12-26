// Side chats as a person meets them: opened by the shortcut, from selected text and from the + menu, answered beside a
// chat that stays as it was, and brought back as a message or a session. Full pages, as these only meet there.
import assert from "node:assert/strict";
import { join } from "node:path";
import { afterEach, beforeEach, it } from "node:test";
import { fileURLToPath } from "node:url";
import { BACKGROUND_CONTEXT as context, sessionOf } from "@earendil-works/pi-roam/v1";
import { makeThing, makeWorkspace, Things } from "@earendil-works/pi-roam/v1/server";
import { SessionDefaultsKind, SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import {
	BROWSER_SKIP,
	DESKTOP,
	ids,
	type OpenedPage,
	openPage,
	owner,
	PHONE,
	Place,
	SHOTS,
	TEST_MODEL_PROVIDER,
	TEST_PLACES,
	targetPath,
	testModelProvider,
	type Viewport,
} from "@earendil-works/pi-roam/v1/testing";

const ROOT = fileURLToPath(new URL("../", import.meta.url));

const ANSWER = "They go to Postgres, in a table with an expiry.";
const SECOND = "Index the expiry column first.";
const MAIN_BOX = '[contenteditable="true"]:not([data-side-chat] *)';
const SIDE_BOX = '[data-side-chat] [contenteditable="true"]';

let page: OpenedPage | undefined;

afterEach(async () => page?.close(context));

beforeEach(() => {
	page = undefined;
});

it("answers beside the chat and hands an answer back", { skip: BROWSER_SKIP }, async () => {
	const { browser, server } = await chatting(DESKTOP);

	await shortcut();
	await focused(SIDE_BOX);
	await browser.call("Input.insertText", { text: "Why Postgres?" });
	await browser.click('[data-side-chat] button[aria-label="Send"]');
	await reads("[data-side-chat]", ANSWER);
	await reads("[data-side-news]", "Knows the chat up to");
	assert.equal(await count("Why Postgres?"), 1);

	await askAgain("And at ten times the load?", SECOND);
	await browser.evaluate(`[...document.querySelectorAll("[data-side-use]")].at(-1).click()`);
	await reads(MAIN_BOX, "From a side chat:");
	await reads(MAIN_BOX, SECOND);
	await focused(MAIN_BOX);
	await browser.screenshot(join(SHOTS, "side-use.png"));

	await browser.click("[data-side-summary]");

	await browser.wait(
		`document.querySelector(${JSON.stringify(MAIN_BOX)}).innerText.split("From a side chat:").length === 3`,
	);

	await browser.screenshot(join(SHOTS, "side-summary.png"));
	assert.deepEqual(browser.errors, []);
	assert.deepEqual(server.errors, []);
});

it("starts a session from an answer", { skip: BROWSER_SKIP }, async () => {
	const { browser, server } = await chatting(DESKTOP);
	const before = await browser.evaluate<string>("location.pathname");

	await shortcut();
	await askAgain("Why Postgres?", ANSWER);
	await browser.click("[data-side-start]");
	await browser.wait(`document.querySelector('[data-side-brief=ready]')?.value === ${JSON.stringify(ANSWER)}`);
	await browser.type("[data-side-brief]", "Add an index. ");
	await browser.click("[data-side-go]");

	await browser.wait(
		`!location.pathname.startsWith(${JSON.stringify(before)}) && !document.querySelector("[data-side-brief]")`,
	);

	await browser.wait(`document.body.innerText.includes("Add an index.")`);
	await browser.screenshot(join(SHOTS, "side-session.png"));
	assert.deepEqual(server.errors, []);
});

it("asks about selected text", { skip: BROWSER_SKIP }, async () => {
	const { browser, server } = await chatting(DESKTOP);

	const { left, right, y } = await browser.evaluate<{ left: number; right: number; y: number }>(`(() => {
		const words = document.createRange();
		words.selectNodeContents(document.querySelector("[data-transcript-answer] p"));
		const { left, right, top, height } = words.getBoundingClientRect();
		return { left, right, y: top + height / 2 };
	})()`);

	for (const [type, x] of [
		["mousePressed", left],
		["mouseMoved", right],
		["mouseReleased", right],
	] as const) {
		await browser.call("Input.dispatchMouseEvent", { type, x, y, button: "left", buttons: 1, clickCount: 1 });
	}

	await browser.click("[data-side-ask]");
	await reads(SIDE_BOX, `> ${ANSWER}`);
	await settled();
	assert.equal(await browser.evaluate<number>(`document.querySelectorAll("[data-side-ask]").length`), 0);
	assert.deepEqual(server.errors, []);
});

it("keeps several, says which has a new answer, and forgets one", { skip: BROWSER_SKIP }, async () => {
	const { browser, server } = await chatting(DESKTOP);

	await shortcut();
	await askAgain("Why Postgres?", ANSWER);
	await press("New side chat", "[data-side-chat] ");
	await browser.wait(`document.querySelector('[data-side-chat="new"]')`);
	await browser.type(SIDE_BOX, "What is SameSite?");
	await browser.click('[data-side-chat] button[aria-label="Send"]');
	await browser.wait(`document.querySelector('[data-side-chat]:not([data-side-chat="new"])')`);

	await browser.evaluate(
		`document.querySelector('[role=tablist] [aria-label^="Close"], [aria-label^="Close"]').click()`,
	);

	await reads("[data-side-line]", "2 side chats");
	await browser.click("[data-side-line] button");
	await reads("[data-side-list]", "What is SameSite?");
	await browser.screenshot(join(SHOTS, "side-list.png"));

	await browser.evaluate(`document.querySelector('[aria-label="More for What is SameSite?"]').click()`);
	await press("Remove", "[role=menuitem]", "");
	await reads("[data-side-line]", "Side chat\nWhy Postgres?");
	assert.deepEqual(server.errors, []);
});

it(
	"opens from the + menu on a phone and shows the chat when an answer goes there",
	{ skip: BROWSER_SKIP },
	async () => {
		const { browser, server } = await chatting(PHONE);

		await browser.click('[aria-label="Add a view"]');
		await reads("[role=dialog]", "Side chat");

		await browser.evaluate(
			`[...document.querySelectorAll("[role=dialog] *")].findLast((e) => e.textContent.trim() === "Side chat").click()`,
		);

		await askAgain("Why Postgres?", ANSWER);
		await browser.colorScheme("dark");
		await browser.screenshot(join(SHOTS, "side-phone.png"));
		await browser.click("[data-side-use]");
		await reads(MAIN_BOX, "From a side chat:");
		await browser.wait(`document.querySelector(${JSON.stringify(MAIN_BOX)}).checkVisibility()`);
		await browser.screenshot(join(SHOTS, "side-phone-used.png"));
		assert.deepEqual(server.errors, []);
	},
);

/** A session whose agent has said ANSWER, as every conversation there does first; SECOND comes next. */
async function chatting(viewport: Viewport): Promise<OpenedPage> {
	const opened = await openPage({ plugins: [ROOT, TEST_MODEL_PROVIDER, TEST_PLACES], as: owner, viewport }, context);
	page = opened;
	const { browser, server } = opened;
	const by = { kind: "person", person: opened.as.person } as const;

	const [pi, home] = await server.host.root(async (ctx) => {
		const things = await ctx.get(Things, {});
		const root = await things.pi({}, ctx);
		const made = await makeWorkspace(things, Place, { workspace: root, name: "Shop", input: {}, by }, ctx);

		return [root, made.workspace] as const;
	}, context);

	const provider = await testModelProvider(
		server,
		{ workspace: home, by: opened.as, script: [ANSWER, SECOND], name: "Demo" },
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

	await opened.open(targetPath([pi, home, session], { kind: "workspace", workspace: session }));
	await browser.type(MAIN_BOX, "Where do login sessions go?");
	await browser.click('button[aria-label="Send"]');
	await reads("[data-transcript-answer]", ANSWER);

	return opened;
}

function theBrowser(): OpenedPage["browser"] {
	assert.ok(page);

	return page.browser;
}

/** Waits until what fades or slides has done so. */
async function settled(): Promise<void> {
	await theBrowser().wait(`document.getAnimations().every((each) => each.playState !== "running")`);
}

async function shortcut(): Promise<void> {
	const key = { key: "j", code: "KeyJ", windowsVirtualKeyCode: 74, modifiers: 2 };
	await theBrowser().call("Input.dispatchKeyEvent", { type: "keyDown", ...key });
	await theBrowser().call("Input.dispatchKeyEvent", { type: "keyUp", ...key });
	await theBrowser().wait(`document.querySelector(${JSON.stringify(SIDE_BOX)})`);
}

async function askAgain(question: string, answer: string): Promise<void> {
	const feet = `document.querySelectorAll("[data-side-use]").length`;
	const before = await theBrowser().evaluate<number>(feet);
	await theBrowser().type(SIDE_BOX, question);
	await theBrowser().click('[data-side-chat] button[aria-label="Send"]');
	await reads("[data-side-chat]", answer);
	await theBrowser().wait(`${feet} > ${String(before)}`);
}

async function reads(selector: string, text: string): Promise<void> {
	await theBrowser().wait(
		`[...document.querySelectorAll(${JSON.stringify(selector)})].some((e) => e.innerText.replace(/\\n+/g, "\\n").includes(${JSON.stringify(text)}))`,
	);
}

async function focused(selector: string): Promise<void> {
	await theBrowser().wait(`document.activeElement?.closest(${JSON.stringify(selector)})`);
}

async function press(label: string, within: string, element = "button"): Promise<void> {
	const found = `[...document.querySelectorAll(${JSON.stringify(within + element)})].find((e) => e.innerText.trim() === ${JSON.stringify(label)})`;
	await theBrowser().wait(found);
	await theBrowser().evaluate(`${found}.click()`);
}

async function count(text: string): Promise<number> {
	return theBrowser().evaluate<number>(`document.body.innerText.split(${JSON.stringify(text)}).length - 1`);
}
