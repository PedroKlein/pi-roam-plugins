import assert from "node:assert/strict";
import { join } from "node:path";
import { afterEach, beforeEach, describe, it } from "node:test";
import { setTimeout } from "node:timers/promises";
import { BROWSER_SKIP, callAnswer, DESKTOP, PHONE, SHOTS, targetPath } from "@earendil-works/pi-roam/v1/testing";
import { type FakeMac, fakeMac } from "./fake-mac.ts";
import { atDesk, must, newWorld, send, sentNow, type World } from "./world.ts";

const MESSAGE = "[contenteditable=true]";
const BOX = "[data-box] textarea";

const QUESTION = JSON.stringify({
	questions: [
		{
			label: "Language",
			prompt: "In which one?",
			type: "single",
			options: [{ label: "English" }, { label: "Both" }],
		},
	],
});

let w: World | undefined;

afterEach(async () => {
	await w?.close();
	w = undefined;
});

const at = async (viewport: typeof DESKTOP) => {
	w = await newWorld({ viewport });
	const page = must(w.page);
	await page.open(targetPath([w.pi, w.setup], { kind: "workspace", workspace: w.setup }));

	return { w, browser: page.browser };
};

it("finds the place while a person writes, sends, and says how it stands", { skip: BROWSER_SKIP }, async () => {
	const { w: here, browser } = await at(DESKTOP);
	let answerFirst: (found: object) => void = () => undefined;

	here.finds = async (asked) =>
		asked.includes("slow today")
			? Promise.resolve({ place: 2, sure: true, why: "It has a checkout" })
			: new Promise((done) => {
					answerFirst = done;
				});

	await browser.click("[data-send-work-row]");
	await browser.type(BOX, "The checkout is slow");
	await browser.wait(`document.querySelector("[data-box]").innerText.includes("Finding the place")`);
	await browser.type(BOX, " today");
	await browser.wait(`document.querySelector("[data-place]")?.innerText.includes("Shop")`);
	answerFirst({ place: 1, sure: true, why: "It is the first" });
	await setTimeout(500);
	assert.match(await browser.evaluate<string>(`document.querySelector("[data-place]").innerText`), /Shop/);
	await browser.type(BOX, " in my-tools");
	await browser.wait(`document.querySelector("[data-place]")?.innerText.includes("My setup, my-tools")`);
	await browser.screenshot(join(SHOTS, "send-found.png"));
	await browser.enter();
	await browser.wait(`document.querySelector("[data-sent=sent]")?.innerText.includes("Done")`);
	await browser.wait(`document.querySelector("[data-sent] [data-session-mark=unread]") !== null`);
	await browser.screenshot(join(SHOTS, "send-sent.png"));
	await press("Undo", "[data-sent]");
	await browser.wait(`document.querySelector("${BOX}").value === "The checkout is slow today in my-tools"`);
	await browser.wait(`document.querySelector("[data-sent]") === null`);
	assert.deepEqual(browser.errors, []);
});

it("asks which place is meant, and sends to the one a person picks", { skip: BROWSER_SKIP }, async () => {
	const { w: here, browser } = await at(DESKTOP);
	here.finds = () => ({ place: 1, sure: false, why: "It has a readme", other: 2, otherWhy: "Its readme is old" });

	here.says.push(
		callAnswer("codemode", { code: `return await tools.pedroklein__ask__tools__ask(${QUESTION});` }),
		"I asked.",
	);

	await browser.click("[data-send-work-row]");
	await browser.type(BOX, "Update the readme please");
	await browser.wait(`document.querySelectorAll("[data-which] button").length === 2`);
	await browser.screenshot(join(SHOTS, "send-which.png"));
	await browser.click("[data-which] button:last-child");
	await browser.wait(`document.querySelector("[data-sent=sent]")?.innerText.includes("Shop")`);
	await browser.wait(`document.querySelector("[data-sent=sent]")?.innerText.includes("Asks you something")`);

	assert.deepEqual(
		(await sentNow(here)).map(({ to }) => to?.name),
		["Shop"],
	);
});

it("works on a phone, where a temporary session can be kept", { skip: BROWSER_SKIP }, async () => {
	const { w: here, browser } = await at(PHONE);
	const home = await atDesk(here, async (desk, ctx) => desk.home({}, ctx));
	await must(here.page).open(targetPath([here.pi, home], { kind: "workspace", workspace: home }));
	await browser.type(BOX, "What is a monad?");
	await press("Temporary", "[data-box]");
	await browser.click("[data-send]");
	await browser.wait(`document.querySelector("[data-sent=sent]")?.innerText.includes("24 hours left")`);
	await browser.screenshot(join(SHOTS, "send-phone.png"));
	await press("Keep", "[data-sent]");
	await browser.wait(`document.querySelectorAll("[data-picker] li").length > 0`);
	await browser.screenshot(join(SHOTS, "send-phone-keep.png"));
	await press("Shop", "[data-picker]");
	await browser.wait(`document.querySelector("[data-sent=sent]")?.innerText.includes("Shop")`);
	assert.deepEqual(browser.errors, []);
});

describe("on a Mac", () => {
	let mac: FakeMac;

	beforeEach(async () => {
		mac = await fakeMac();
	});

	afterEach(async () => {
		await w?.close();
		w = undefined;
		await mac.close();
	});

	it("writes what is said into a session's message box, and into the page's", { skip: BROWSER_SKIP }, async () => {
		const { w: here, browser } = await at(DESKTOP);
		const { session } = await send(here, "Fix the build of my-tools");
		const path = [here.pi, here.setup, must(session)];
		await must(here.page).open(targetPath(path, { kind: "workspace", workspace: must(session) }));
		await browser.click("[data-mic]");
		const id = await mac.told("talk");
		await mac.says({ kind: "heard", id, text: "Yes, but only for guests,", live: " and" });

		for (const level of [20, 60, 90, 40, 70, 30, 80, 50]) {
			await mac.says({ kind: "heard", id, level });
		}

		await browser.wait(`document.querySelector("${MESSAGE}")?.innerText.includes("Yes, but only for guests,")`);
		await browser.screenshot(join(SHOTS, "send-mic.png"));
		await browser.click("[data-mic]");
		await mac.told("hush", (hushed) => hushed === id);
		await mac.says({ kind: "ended", id, text: "Yes, but only for guests, and write a test" });

		await browser.wait(
			`document.querySelector("${MESSAGE}").innerText.trim() === "Yes, but only for guests, and write a test"`,
		);

		await browser.click("[data-send-work-row]");
		await browser.type(BOX, "Look at");
		await browser.click("[data-box] [data-mic]");
		const other = await mac.told("talk", (each) => each !== id);
		await mac.says({ kind: "ended", id: other, text: "the backup job" });
		await browser.wait(`document.querySelector("${BOX}").value === "Look at the backup job"`);
		assert.deepEqual(browser.errors, []);
	});

	it("has the shortcut and the rest in the person's settings", { skip: BROWSER_SKIP }, async () => {
		const { w: here, browser } = await at(DESKTOP);
		const place = targetPath([here.pi, here.setup], { kind: "workspace", workspace: here.setup });
		await must(here.page).open(`${place}?modal=pi.chrome.me/preferences`);
		await browser.wait(`document.querySelector("[data-shortcut]")?.innerText.includes("Space")`);
		await browser.wait(`document.body.innerText.includes("Dictation language")`);
		await browser.evaluate(`document.querySelector("[data-shortcut]").scrollIntoView()`);
		await browser.wait(`document.body.innerText.includes("Choose a model")`);
		await browser.screenshot(join(SHOTS, "send-settings.png"));
		await browser.click("[data-shortcut]");

		await browser.evaluate(
			`document.querySelector("[data-shortcut]").dispatchEvent(new KeyboardEvent("keydown", { code: "KeyJ", key: "j", metaKey: true, ctrlKey: true, bubbles: true }))`,
		);

		await mac.told("config", ({ shortcut }) => shortcut?.code === 38);
		await mac.says({ kind: "shortcut", error: "Another app uses this shortcut." });
		await browser.wait(`document.body.innerText.includes("Another app uses this shortcut.")`);
		assert.deepEqual(browser.errors, []);
	});
});

/** Presses the button in `where` whose words begin with `name`. */
async function press(name: string, where: string): Promise<void> {
	const { browser } = must(must(w).page);
	const find = `[...document.querySelectorAll(${JSON.stringify(`${where} button`)})].find((each) => each.innerText.trim().startsWith(${JSON.stringify(name)}))`;
	await browser.wait(`${find} !== undefined`);
	await browser.evaluate(`${find}.click()`);
}
