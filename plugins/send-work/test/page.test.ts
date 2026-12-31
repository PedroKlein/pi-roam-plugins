import assert from "node:assert/strict";
import { join } from "node:path";
import { afterEach, it } from "node:test";
import { BROWSER_SKIP, DESKTOP, PHONE, SHOTS, targetPath } from "@earendil-works/pi-roam/v1/testing";
import { atDesk, must, newWorld, sentNow, type World } from "./world.ts";

const BOX = "[data-box] textarea";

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
	const { browser } = await at(DESKTOP);
	await browser.click("[data-send-work-row]");
	await browser.type(BOX, "Fix the build of my-tools");
	await browser.wait(`document.querySelector("[data-place]")?.innerText.includes("My setup, my-tools")`);
	await browser.screenshot(join(SHOTS, "send-found.png"));
	await browser.enter();
	await browser.wait(`document.querySelector("[data-sent=sent]")?.innerText.includes("Done")`);
	await browser.screenshot(join(SHOTS, "send-sent.png"));
	await press("Undo", "[data-sent]");
	await browser.wait(`document.querySelector("${BOX}").value === "Fix the build of my-tools"`);
	await browser.wait(`document.querySelector("[data-sent]") === null`);
	assert.deepEqual(browser.errors, []);
});

it("asks which place is meant, and sends to the one a person picks", { skip: BROWSER_SKIP }, async () => {
	const { w: here, browser } = await at(DESKTOP);
	here.finds = () => ({ place: 1, sure: false, why: "It has a readme", other: 2, otherWhy: "Its readme is old" });
	await browser.click("[data-send-work-row]");
	await browser.type(BOX, "Update the readme please");
	await browser.wait(`document.querySelectorAll("[data-which] button").length === 2`);
	await browser.screenshot(join(SHOTS, "send-which.png"));
	await browser.click("[data-which] button:last-child");
	await browser.wait(`document.querySelector("[data-sent=sent]")?.innerText.includes("Shop")`);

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

/** Presses the button in `where` whose words begin with `name`. */
async function press(name: string, where: string): Promise<void> {
	const { browser } = must(must(w).page);
	const find = `[...document.querySelectorAll(${JSON.stringify(`${where} button`)})].find((each) => each.innerText.trim().startsWith(${JSON.stringify(name)}))`;
	await browser.wait(`${find} !== undefined`);
	await browser.evaluate(`${find}.click()`);
}
