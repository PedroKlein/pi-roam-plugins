// The Browser pane on a real page: a session's agent (the test model) opens pages and tabs with the browser tools,
// and the pane of the person watching the session opens by itself, live, with the agent's active tab.
import assert from "node:assert/strict";
import { join } from "node:path";
import { it } from "node:test";
import { SHOTS } from "@earendil-works/pi-roam/v1/testing";
import { browsing, PAGE_SKIP, TOOLS } from "./browsing.ts";

const FIRST = "data:text/html,<title>First</title><h1>First page</h1>";
const SECOND = "data:text/html,<title>Second</title><h1>Second tab</h1>";

const SCRIPT = `
	await ${TOOLS}.open({ url: ${JSON.stringify(FIRST)} });
	const { tabs } = await ${TOOLS}.tab({ action: "new", url: ${JSON.stringify(SECOND)} });
	return tabs;
`;

it(
	"opens the Browser pane by itself when the agent browses, showing its active tab live",
	{ skip: PAGE_SKIP },
	async () => {
		await using at = await browsing([[SCRIPT, "Both are open."]]);
		const { browser } = at;
		await at.say("Open both pages.", "Both are open.");
		await browser.wait(`document.querySelector("[data-browser-pane] img")?.naturalWidth > 0`);
		await browser.wait(`document.querySelector("[data-browser-pane]")?.innerText.includes("Second")`);

		// The browser's window takes the pane's shape (at least 640 wide), so the page fills the pane.
		await browser.wait(`(() => {
		const view = document.querySelector("[data-browser-pane] [role=application]").getBoundingClientRect();
		const frame = document.querySelector("[data-browser-pane] img");
		return frame.naturalWidth >= 640 && Math.abs(frame.naturalWidth / frame.naturalHeight - view.width / view.height) < 0.05;
	})()`);

		await browser.screenshot(join(SHOTS, "browser-pane.png"));

		assert.equal(
			await browser.evaluate<boolean>(
				`[...document.querySelectorAll("[data-browser-pane] button")].some((b) => b.textContent === "Take control")`,
			),
			true,
		);

		assert.deepEqual(browser.errors, []);
		assert.deepEqual(at.page.server.errors, []);
	},
);
