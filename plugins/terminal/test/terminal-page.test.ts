import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import { callAnswer, DESKTOP, PHONE } from "@earendil-works/pi-roam/v1/testing";
import type { App } from "../contract.ts";
import { ORDERS } from "./machine.ts";
import { type Page, page } from "./world.ts";

const WINDOW = "[data-terminal-window]";
const SIDE = "[data-terminal-side]";
const LIST = "[data-terminal-list]";
const CTRL = 2;
/** What Pi Roam reads as `mod`: Cmd on a Mac, Ctrl elsewhere. */
const MOD = process.platform === "darwin" ? 4 : CTRL;
const SHIFT = 8;

/** Says which key it got, and ends with "q". */
const KEYS: App = {
	id: "keys",
	name: "Keys",
	command: `pwd; while read -rsn1 k; do [ "$k" = q ] && break; printf 'got %q\\n' "$k"; done`,
	key: "ctrl+shift+x",
	shows: "window",
	tells: false,
	agents: false,
};

let p: Page;

afterEach(async () => {
	const { errors } = p.browser;
	await p.close();
	assert.deepEqual(errors, []);
});

describe("an app's key", { timeout: 60_000 }, () => {
	it("opens the app in the window where Pi works, and hides and shows it", async () => {
		p = await page(DESKTOP);
		await p.save(KEYS);
		await p.goTo((await p.session()).session);
		await commandReady("Keys");

		await press("X", CTRL | SHIFT);
		await shows(WINDOW, p.machine.storefront);
		await shows(WINDOW, "storefront, branch main");

		await keysInside();
		await press("Escape");
		await shows(WINDOW, "got $'\\E'");

		await press("X", CTRL | SHIFT);
		await gone(WINDOW);

		await press("X", CTRL | SHIFT);
		await shows(WINDOW, "got $'\\E'");
	});

	it("puts the keys into another app that its key shows instead", async () => {
		p = await page(DESKTOP);
		await p.save(KEYS);
		await p.save({ ...KEYS, id: "more", name: "More", key: "ctrl+shift+y" });
		await p.goTo((await p.session()).session);
		await commandReady("More");

		await press("X", CTRL | SHIFT);
		await shows(WINDOW, p.machine.storefront);
		await keysInside();
		await press("Y", CTRL | SHIFT);
		await p.browser.wait(`document.querySelector('${WINDOW} [aria-selected="true"]')?.innerText.includes("More")`);
		await shows(WINDOW, p.machine.storefront);
		await keysInside();
		await press("m");
		await shows(WINDOW, "got m");
		await press("X", CTRL | SHIFT);
		await p.browser.wait(`document.querySelector('${WINDOW} [aria-selected="true"]')?.innerText.includes("Keys")`);
		await shows(WINDOW, p.machine.storefront);
		await keysInside();
		await press("k");
		await shows(WINDOW, "got k");
	});

	it("is Ctrl+Shift for the list and the apps that come with the plugin", async () => {
		p = await page(DESKTOP);
		await p.goTo((await p.session()).session);
		await commandReady("nvim");
		await press("A", CTRL | SHIFT);
		await shows(LIST, "Everywhere");
	});

	it("opens the list from inside an app, which doesn't get the key", async () => {
		p = await page(DESKTOP);
		await p.save(KEYS);
		await p.goTo((await p.session()).session);
		await commandReady("Keys");
		await press("X", CTRL | SHIFT);
		await shows(WINDOW, p.machine.storefront);
		await keysInside();

		await press("A", CTRL | SHIFT);
		await shows(LIST, "Everywhere");
		await press("Escape");
		await gone(LIST);

		await press("X", CTRL | SHIFT);
		await shows(WINDOW, p.machine.storefront);
		await keysInside();
		await press("m");
		await shows(WINDOW, "got m");
		assert.equal(await count(`${WINDOW} [role="tab"]`), 1);
		assert.ok(!(await p.browser.evaluate<string>(`document.querySelector('${WINDOW}').innerText`)).includes("001"));
	});

	it("starts nothing twice, and closes the window when the person quits the app", async () => {
		p = await page(DESKTOP);
		await p.save(KEYS);
		await p.goTo((await p.session()).session);
		await commandReady("Keys");

		await press("X", CTRL | SHIFT);
		await shows(WINDOW, p.machine.storefront);
		assert.equal(await count(`${WINDOW} [role="tab"]`), 1);

		await keysInside();
		await press("q");
		await gone(WINDOW);
	});
});

describe("the list to open from", { timeout: 60_000 }, () => {
	it("opens an app in another worktree of the repo, beside the one where Pi works", async () => {
		p = await page(DESKTOP);
		await p.save(KEYS);
		await p.goTo((await p.session()).session);
		await commandReady("Keys");
		await press("X", CTRL | SHIFT);
		await shows(WINDOW, p.machine.storefront);
		await press("X", CTRL | SHIFT);
		await gone(WINDOW);

		await openList("Keys");
		await p.browser.click("[data-terminal-where]");
		await shows(LIST, "Not on this machine");
		await choose("checkout-redesign");

		await shows(WINDOW, p.machine.redesign);
		await shows(WINDOW, "storefront, branch checkout-redesign");
		assert.equal(await count(`${WINDOW} [role="tab"]`), 2);
	});

	it("puts the keys into the app it shows, with another one beside the chat", async () => {
		p = await page(DESKTOP);
		await p.save({ ...KEYS, id: "side", name: "Side", key: undefined, shows: "beside" });
		await p.save(KEYS);
		await p.goTo((await p.session()).session);
		await commandReady("Keys");
		await openList("Side");
		await choose("Side");
		await shows(SIDE, p.machine.storefront);
		await press("X", CTRL | SHIFT);
		await shows(WINDOW, p.machine.storefront);
		await press("X", CTRL | SHIFT);
		await gone(WINDOW);
		await p.browser.click(`${SIDE} [role="tab"]`);

		await openList("Keys");
		await choose("Keys");
		await shows(WINDOW, p.machine.storefront);
		await keysInside();
		await press("k");
		await shows(WINDOW, "got k");
	});

	it("runs a typed command", async () => {
		p = await page(DESKTOP);
		await p.goTo((await p.session()).session);

		await openList("echo typed $((40+2))");
		await choose("Run");

		await shows(WINDOW, "typed 42");
		await shows(WINDOW, "Ended with exit code 0");
	});

	it("goes back from the folders with Escape", async () => {
		p = await page(DESKTOP);
		await p.goTo((await p.session()).session);

		await openList("");
		await p.browser.click("[data-terminal-where]");
		await shows(LIST, "Pi works here");
		await press("Escape");
		await shows(LIST, "Everywhere");
	});

	it("offers the session's own repo without Places", async () => {
		p = await page(DESKTOP, false);
		await p.goTo((await p.session()).session);

		await openList("");
		await p.browser.click("[data-terminal-where]");
		await shows(LIST, "checkout-redesign");
		await shows(LIST, "Another folder");
		assert.doesNotMatch(await p.browser.text(LIST), /orders-api|Places/);
	});

	it("fills a phone, and opens the window there", async () => {
		p = await page(PHONE);
		await p.save({ ...KEYS, shows: "beside" });
		await p.goTo((await p.session()).session);

		await openList("Keys");
		assert.equal((await p.browser.box(LIST)).width, PHONE.width);
		await choose("Keys");
		await shows(WINDOW, p.machine.storefront);
	});
});

describe("in the desktop app, which draws its buttons over the page's top", { timeout: 60_000 }, () => {
	for (const [size, viewport] of Object.entries({ DESKTOP, PHONE })) {
		it(`keeps everything below them (${size})`, async () => {
			p = await page(viewport);
			await p.goTo((await p.session()).session);

			await p.browser.evaluate(
				`document.documentElement.style.cssText += "--titlebar-area-y: 0px; --titlebar-area-height: 60px"`,
			);

			await openList("");
			assert.ok((await p.browser.box(LIST)).y >= 60);
			await p.browser.click("[data-terminal-edit]");
			assert.ok((await p.browser.box("[data-terminal-apps]")).y >= 60);
			await p.browser.click("[data-terminal-apps] [aria-label='Close']");
			await gone("[data-terminal-apps]");
			await openList("sleep 60");
			await choose("Run");
			await shows(WINDOW, "sleep 60");
			assert.ok((await p.browser.box(WINDOW)).y >= 60);
		});
	}
});

describe("beside the chat", { timeout: 60_000 }, () => {
	it("moves out of the window, and lines go to the message", async () => {
		p = await page(DESKTOP);
		await p.save(KEYS);
		const { session, hears } = await p.session({ answers: ["Read."] });
		await p.goTo(session);
		await commandReady("Keys");
		await press("X", CTRL | SHIFT);
		await shows(WINDOW, p.machine.storefront);

		await p.browser.click("[data-terminal-beside]");
		await gone(WINDOW);
		await shows(SIDE, p.machine.storefront);

		await selectSecondLine();
		await p.browser.click("[data-terminal-say]");
		await p.browser.type('[contenteditable="true"]', "What is this?");
		await p.browser.enter();

		const heard = await hears(/Read\./);
		assert.match(heard, /From the terminal .*Keys/);
		assert.ok(heard.includes(p.machine.storefront.slice(4)));
	});
});

describe("the saved apps", { timeout: 60_000 }, () => {
	it("takes a new one with a key and a repo, which opens there", async () => {
		p = await page(DESKTOP);
		await p.goTo((await p.session()).session);

		await openList("");
		await p.browser.click("[data-terminal-edit]");
		await p.browser.click("[data-terminal-new-app]");
		await p.browser.type('[name="name"]', "Where");
		await p.browser.type('[name="command"]', "pwd; sleep 60");
		await p.browser.click("[data-app-key]");
		await press("Y", CTRL | SHIFT);
		await p.browser.click("[data-app-repo]");
		await clickText('[role="option"]', "orders-api");
		await clickText("[data-terminal-apps] button", "Save");
		await p.browser.wait(`document.querySelector('[data-app="Where"]')`);
		await p.browser.click("[data-terminal-apps] [aria-label='Close']");
		await commandReady("Where");

		await press("Y", CTRL | SHIFT);
		await shows(WINDOW, p.machine.orders);
	});
});

describe("what Pi waits for", { timeout: 60_000 }, () => {
	it("stands under the message box until someone stops it", async () => {
		p = await page(DESKTOP);

		await p.save({
			...KEYS,
			name: "Deploy",
			command: "echo pushing; sleep 60",
			repo: ORDERS,
			tells: true,
			agents: true,
		});

		const code = `return await tools.pedroklein__terminal__apps__start({ name: "Deploy" })`;
		const { session, say } = await p.session({ answers: [callAnswer("codemode", { code }), "I wait for it."] });
		await p.goTo(session);
		await say("Deploy");

		await shows("main", "Deploy is running");
		await shows("main", "pushing");
		await clickText("[data-terminal-waits] button", "Stop waiting");
		await gone("[data-terminal-waits]");
	});
});

async function press(key: string, modifiers = 0): Promise<void> {
	const code = /^[a-z]$/i.test(key) ? `Key${key.toUpperCase()}` : key;
	const windowsVirtualKeyCode = key === "Escape" ? 27 : key.toUpperCase().charCodeAt(0);
	const event = { key, code, modifiers, windowsVirtualKeyCode };
	const text = key.length === 1 && modifiers === 0 ? { text: key } : {};

	await p.browser.call("Input.dispatchKeyEvent", {
		type: text.text === undefined ? "rawKeyDown" : "keyDown",
		...event,
		...text,
	});

	await p.browser.call("Input.dispatchKeyEvent", { type: "keyUp", ...event });
}

async function shows(selector: string, text: string): Promise<void> {
	await p.browser.wait(
		`document.querySelector(${JSON.stringify(selector)})?.innerText.includes(${JSON.stringify(text)})`,
	);
}

async function keysInside(): Promise<void> {
	await p.browser.wait(
		`document.activeElement?.closest(${JSON.stringify(`${WINDOW} [data-terminal-input]`)}) != null`,
	);
}

async function gone(selector: string): Promise<void> {
	await p.browser.wait(`document.querySelector(${JSON.stringify(selector)}) === null`);
}

async function count(selector: string): Promise<number> {
	return p.browser.evaluate(`document.querySelectorAll(${JSON.stringify(selector)}).length`);
}

async function clickText(selector: string, text: string): Promise<void> {
	const found = `[...document.querySelectorAll(${JSON.stringify(selector)})].find((each) => each.innerText.includes(${JSON.stringify(text)}))`;
	await p.browser.wait(`${found} !== undefined`);
	await p.browser.evaluate(`${found}.click()`);
}

async function choose(text: string): Promise<void> {
	await clickText(`${LIST} [role="option"]`, text);
}

async function openList(query: string): Promise<void> {
	await p.browser.click("[data-terminal-open]");
	await shows(LIST, "Everywhere");

	if (query !== "") {
		await p.browser.type(`${LIST} input`, query);
		await p.browser.wait(`!document.querySelector('${LIST}').innerText.includes("Everywhere")`);
	}
}

/** Cmd+K lists the app's command, so its key works too. */
async function commandReady(name: string): Promise<void> {
	await press("K", MOD);
	await p.browser.type('[role="dialog"] input', `Open ${name}`);

	await p.browser.wait(
		`document.querySelector('[role="dialog"]')?.innerText.includes(${JSON.stringify(`Open ${name}`)})`,
	);

	await press("Escape");
	await gone('[role="dialog"]');
}

/** The first line is the prompt with the command, the second its folder. */
async function selectSecondLine(): Promise<void> {
	const lines = `[...document.querySelectorAll('${SIDE} [data-terminal-screen] *')].filter((each) => each.children.length === 0 && each.innerText.trim() === ${JSON.stringify(p.machine.storefront)})`;
	await p.browser.wait(`${lines}.length > 0`);

	const at = await p.browser.evaluate<{ x: number; y: number; width: number }>(
		`(({ x, y, width, height }) => ({ x, y: y + height / 2, width }))(${lines}[0].getBoundingClientRect())`,
	);

	const mouse = async (type: string, x: number, buttons: number) =>
		p.browser.call("Input.dispatchMouseEvent", { type, x, y: at.y, button: "left", buttons, clickCount: 1 });

	await mouse("mousePressed", at.x + 1, 1);
	await mouse("mouseMoved", at.x + 40, 1);
	await mouse("mouseMoved", at.x + at.width - 1, 1);
	await mouse("mouseReleased", at.x + at.width - 1, 0);
}
