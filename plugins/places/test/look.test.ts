import assert from "node:assert/strict";
import { join } from "node:path";
import { afterEach, beforeEach, it } from "node:test";
import { fileURLToPath } from "node:url";
import { BACKGROUND_CONTEXT as context } from "@earendil-works/pi-roam/v1";
import { BROWSER_SKIP, DESKTOP, type OpenedPage, openPage, owner, SHOTS } from "@earendil-works/pi-roam/v1/testing";

const ROOT = fileURLToPath(new URL("../", import.meta.url));

let page: OpenedPage | undefined;

beforeEach(async () => {
	if (BROWSER_SKIP !== false) {
		return;
	}

	page = await openPage({ plugins: [ROOT], as: owner, viewport: DESKTOP }, context);
});

afterEach(async () => {
	await page?.close(context);
});

it("shows the tool switches of Profiles and Workstreams", { skip: BROWSER_SKIP }, async () => {
	assert.ok(page);
	const { browser } = page;
	await page.open("/?app=pi.coding.app");
	await browser.click('button[aria-label="Show all things"]');
	await browser.wait(`[...document.querySelectorAll("button")].some((b) => b.textContent.startsWith("Agent tools"))`);

	await browser.evaluate(
		`[...document.querySelectorAll("button")].find((b) => b.textContent.startsWith("Agent tools")).click()`,
	);

	await browser.wait(`[...document.querySelectorAll("a")].some((a) => a.textContent === "Profiles and Workstreams")`);

	const href = await browser.evaluate<string>(
		`[...document.querySelectorAll("a")].find((a) => a.textContent === "Profiles and Workstreams").getAttribute("href")`,
	);

	await page.open(href);
	await browser.wait(`document.body.innerText.includes("Search workstreams")`);
	await browser.screenshot(join(SHOTS, "places-tools.png"));

	assert.deepEqual(browser.errors, []);
	assert.deepEqual(page.server.errors, []);
});
