// An agent that needs a person in the browser: the card in the chat, control in the pane, and the note that comes back.
import assert from "node:assert/strict";
import { join } from "node:path";
import { it } from "node:test";
import { SHOTS } from "@earendil-works/pi-roam/v1/testing";
import { browsing, PAGE_SKIP, site, TOOLS } from "./browsing.ts";

const REASON = "Sign in to Northwind, then hand back. I'll continue on the orders page.";
const ASKS = `return await ${TOOLS}.handoff({ reason: ${JSON.stringify(REASON)} })`;
const card = `document.querySelector("[data-browser-asks]")`;

it("asks a person to take over, and goes on with their note once they hand back", { skip: PAGE_SKIP }, async () => {
	await using pages = await site({ "/": "<title>Sign in</title><h1>Sign in</h1>" });
	await using at = await browsing([
		[`await ${TOOLS}.open({ url: "${pages.url}/" }); ${ASKS}`, "I asked you to sign in."],
		[`return await ${TOOLS}.snapshot({})`, "I went on."],
	]);
	const { browser, press, say } = at;
	await say("Export the orders.", "I asked you to sign in.");
	await browser.wait(`${card}?.innerText.includes(${JSON.stringify(REASON)})`);
	await browser.screenshot(join(SHOTS, "browser-needs-you.png"));
	await browser.evaluate(`${card}.querySelector("button").click()`);
	const note = `[data-browser-pane] input[maxlength]`;
	await browser.wait(`document.querySelector("${note}")`);
	await browser.type(note, "Signed in with the test account");
	await browser.screenshot(join(SHOTS, "browser-hand-off.png"));
	await press("Hand back");

	await browser.wait(
		`document.querySelector("[data-browser-ended=resolved]")?.innerText.includes("Signed in with the test account")`,
	);

	await browser.wait(`document.body.innerText.includes("I went on.")`);
	await browser.wait(`${card} === null`);
	assert.deepEqual(browser.errors, []);
	assert.deepEqual(at.page.server.errors, []);
});

it("tells the agent when the person can't do it now", { skip: PAGE_SKIP }, async () => {
	await using at = await browsing([
		[ASKS, "I asked you."],
		["return 1", "I'll do without it."],
	]);
	const { browser, say } = at;
	await say("Export the orders.", "I asked you.");
	await browser.wait(card);
	await browser.evaluate(`[...${card}.querySelectorAll("button")].at(-1).click()`);
	await browser.wait(`document.querySelector("[data-browser-ended=declined]")`);
	await browser.wait(`document.body.innerText.includes("I'll do without it.")`);
});
