// The Desk as a person meets it: something written down from anywhere finds its place, comes back on its day, has small
// steps, and a person who comes back is told where they were.
import assert from "node:assert/strict";
import { join } from "node:path";
import { afterEach, beforeEach, it } from "node:test";
import { BACKGROUND_CONTEXT as context, Workspace, type WorkspaceId, withTicks } from "@earendil-works/pi-roam/v1";
import { BROWSER_SKIP, DESKTOP, PHONE, SHOTS } from "@earendil-works/pi-roam/v1/testing";
import { ask, type Chatting, chatting, MAIN_BOX } from "./chatting.ts";

const PAPER = "[data-capture] textarea";
const HOURS_AWAY = 3.5;
const CTRL_ALT = 3;
const COMMAND_SHIFT = 12;

let page: Chatting | undefined;

beforeEach(() => {
	page = undefined;
});

afterEach(async () => page?.close(context));

it("keeps a thought from a shortcut and says where it went", { skip: BROWSER_SKIP }, async () => {
	const { browser, server } = await at(DESKTOP, "REMEMBER");
	await write("The VPN needs the token first");
	await browser.screenshot(join(SHOTS, "capture.png"));
	await browser.enter();
	await browser.wait(`document.querySelector("[data-capture]") === null`);
	await reads("[data-told=remember]", "Kept in Remember");
	await browser.screenshot(join(SHOTS, "told.png"));

	await press("Change", "[data-told]");
	await press("Tomorrow", "body", "[role=menuitem]");
	await reads("[data-told=todo]", "Kept for Tomorrow");
	await browser.click("[data-desk-row]");
	await reads("[data-coming]", "The VPN needs the token first");
	assert.deepEqual(browser.errors, []);
	assert.deepEqual(server.errors, []);
});

it("asks on the Desk about a thought it can't place, and undoes one", { skip: BROWSER_SKIP }, async () => {
	const { browser, server } = await at(DESKTOP, "UNSURE");
	await write("hmm bananas?");
	await browser.enter();
	await reads("[data-told=unsorted]", "not sorted yet");
	await reads("[data-desk-row]", "1");
	await browser.click("[data-desk-row]");
	await press("Remember", "[data-unsorted]");
	await reads("[data-remember]", "hmm bananas?");
	await browser.escape();
	await browser.wait(`document.querySelector("[data-desk]") === null`);

	await write("never mind");
	await browser.enter();
	await press("Undo", "[data-told]");
	await browser.wait(`document.querySelector("[data-told]") === null`);
	assert.deepEqual(server.errors, []);
});

it("keeps nothing on Escape", { skip: BROWSER_SKIP }, async () => {
	const { browser } = await at(DESKTOP);
	await write("hmm bananas?");
	await browser.escape();
	await browser.wait(`document.querySelector("[data-capture]") === null`);
	assert.equal(await browser.evaluate(`document.querySelector("[data-told]")`), null);
	assert.equal(await browser.evaluate(`document.querySelector("[data-desk-row]").innerText.trim()`), "Desk");
});

it("shows the first open step of the todo being done now", { skip: BROWSER_SKIP }, async () => {
	const { browser, server } = await at(DESKTOP);
	await browser.click("[data-desk-row]");
	await browser.type("[data-desk-write]", "Move the backups");
	await browser.enter();
	await press("Todo", "[data-unsorted]");
	await choose("Move the backups", "Make it Now");
	await reads("[data-rail-now]", "Move the backups");

	for (const step of ["Format the disk", "Copy last month"]) {
		await browser.type("[data-add-step]", step);
		await browser.enter();
		await reads("[data-steps]", step);
	}

	await reads("[data-rail-now]", "Format the disk");
	await browser.click('[aria-label="Done: Format the disk"]');
	await reads("[data-rail-now]", "Copy last month");
	await reads("[data-now]", "1 of 2 steps");
	await browser.screenshot(join(SHOTS, "steps.png"));
	assert.deepEqual(browser.errors, []);
	assert.deepEqual(server.errors, []);
});

it("puts a todo out of sight until its day", { skip: BROWSER_SKIP }, async () => {
	const { browser, server } = await at(DESKTOP);
	await browser.click("[data-desk-row]");
	await browser.type("[data-desk-write]", "Renew the certificate");
	await browser.enter();
	await press("Todo", "[data-unsorted]");
	await reads("[data-desk-row]", "1");
	await choose("Renew the certificate", "Bring it back", "Tomorrow");
	await reads("[data-coming]", "Tomorrow");
	await browser.wait(`document.querySelector("[data-desk-row]").innerText.trim() === "Desk"`);

	await later(24);
	await browser.escape();
	await browser.click("[data-desk-row]");
	await browser.wait(`document.querySelector("[data-todo]")`);
	await reads("[data-todo]", "Renew the certificate");
	assert.deepEqual(server.errors, []);
});

it("lists what waits in sessions, on a phone", { skip: BROWSER_SKIP }, async () => {
	const opened = await at(PHONE);
	const { browser, server } = opened;
	await browser.type(MAIN_BOX, "Write the ADRs.");
	await browser.click("[data-later]");
	await reads("[data-later-strip]", "Write the ADRs.");
	await browser.evaluate(`history.pushState(null, "", location.pathname + "?modal=pedroklein.adhd.desk")`);
	await browser.evaluate(`dispatchEvent(new PopStateEvent("popstate"))`);
	await reads("[data-waiting]", "Login sessions");
	await reads("[data-waiting]", "Pi is done");
	await ask(opened, opened.session, "Every hour or every day?");
	await reads("[data-waiting]", "Waits for you");
	await browser.colorScheme("dark");
	await browser.screenshot(join(SHOTS, "desk-phone.png"));
	assert.deepEqual(server.errors, []);
});

it("gives back what was kept in a session that is gone", { skip: BROWSER_SKIP }, async () => {
	const { browser, server, as } = await at(DESKTOP);
	await browser.type(MAIN_BOX, "Write the ADRs.");
	await browser.click("[data-later]");
	await reads("[data-later-strip]", "Write the ADRs.");
	const path = await browser.evaluate<WorkspaceId[]>(`location.pathname.split("/").filter(Boolean)`);
	const [home, workspace] = path.slice(-2);
	assert.ok(home !== undefined && workspace !== undefined);

	await (await server.client(as, context)).root(async (ctx) => {
		await withTicks(await ctx.get(Workspace, { workspace: home }), "move")?.removeWorkspace({ workspace }, ctx);
	}, context);

	await browser.click("[data-desk-row]");
	await reads("[data-waiting=gone]", "Login sessions");
	await press("Sort them here", "[data-waiting]");
	await reads("[data-unsorted]", "Write the ADRs.");
	await browser.wait(`document.querySelector("[data-waiting]") === null`);
	assert.deepEqual(server.errors, []);
});

it("tells a person who comes back where they were", { skip: BROWSER_SKIP }, async () => {
	const { browser, server } = await at(
		DESKTOP,
		"WANTED: Login sessions that survive a restart.\nSINCE: Pi put them in Postgres.\nWAITS: Whether to index the expiry.",
	);

	await browser.type(MAIN_BOX, "Write the ADRs.");
	await browser.click("[data-later]");
	await reads("[data-later-strip]", "Write the ADRs.");
	await later(HOURS_AWAY);
	await browser.evaluate(`dispatchEvent(new PointerEvent("pointermove"))`);
	await reads("[data-where]", "Away for 3 hours");
	await reads("[data-where]", "Login sessions that survive a restart.");
	await reads("[data-where]", "Whether to index the expiry.");
	await browser.screenshot(join(SHOTS, "where.png"));

	await browser.type(MAIN_BOX, "Every hour.");
	await browser.click('button[aria-label="Send"]');
	await browser.wait(`document.querySelector("[data-where]") === null`);
	await reads("[data-later-strip]", "Write the ADRs.");
	assert.deepEqual(browser.errors, []);
	assert.deepEqual(server.errors, []);
});

/** A session whose model says `first`, to its chat and to what the plugin asks it on the side. */
async function at(viewport: Parameters<typeof chatting>[0], first?: string): Promise<Chatting> {
	page = await chatting(viewport, first);

	return page;
}

function theBrowser(): Chatting["browser"] {
	assert.ok(page);

	return page.browser;
}

/** Moves the page's clock. */
async function later(hours: number): Promise<void> {
	await theBrowser().evaluate(
		`{ const now = Date.now; const by = ${String(hours * 3_600_000)}; const Was = Date; Date = class extends Was { constructor(...a) { super(...(a.length ? a : [now() + by])); } static now() { return now() + by; } }; }`,
	);
}

async function write(text: string): Promise<void> {
	const modifiers = process.platform === "darwin" ? COMMAND_SHIFT : CTRL_ALT;
	const key = { key: "k", code: "KeyK", windowsVirtualKeyCode: 75, modifiers };
	await theBrowser().call("Input.dispatchKeyEvent", { type: "keyDown", ...key });
	await theBrowser().call("Input.dispatchKeyEvent", { type: "keyUp", ...key });
	await theBrowser().wait(`document.activeElement === document.querySelector("${PAPER}")`);
	await theBrowser().call("Input.insertText", { text });
}

async function choose(what: string, ...items: readonly string[]): Promise<void> {
	await theBrowser().click(`[aria-label="More for ${what}"]`);

	for (const item of items) {
		await press(item, "body", "[role=menuitem]");
	}
}

async function reads(selector: string, text: string): Promise<void> {
	await theBrowser().wait(
		`[...document.querySelectorAll(${JSON.stringify(selector)})].some((e) => e.innerText.includes(${JSON.stringify(text)}))`,
	);
}

async function press(label: string, within: string, element = "button"): Promise<void> {
	const found = `[...document.querySelectorAll(${JSON.stringify(within)})].flatMap((e) => [...e.querySelectorAll(${JSON.stringify(element)})]).findLast((e) => e.innerText?.trim() === ${JSON.stringify(label)})`;
	await theBrowser().wait(found);
	await theBrowser().evaluate(`${found}.click()`);
}
