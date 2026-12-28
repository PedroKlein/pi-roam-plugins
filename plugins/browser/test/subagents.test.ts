// A subagent browses in a browser of its own, which people choose in the pane.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { join } from "node:path";
import { it } from "node:test";
import { SHOTS } from "@earendil-works/pi-roam/v1/testing";
import { browsing, PAGE_SKIP, site, TOOLS } from "./browsing.ts";

it("gives a subagent a browser of its own, and shows the one chosen", { skip: PAGE_SKIP }, async () => {
	await using pages = await site({
		"/orders": "<title>Orders</title><h1>Orders</h1>",
		"/prices": "<title>Prices list</title><h1>Prices</h1>",
	});

	// The test model answers a subagent with the same turn: only the main agent can spawn.
	await using at = await browsing([
		[
			`const main = "pi__subagents__tools__spawn" in tools;
			await ${TOOLS}.open({ url: "${pages.url}/" + (main ? "orders" : "prices") });
			if (main) await tools.pi__subagents__tools__spawn({ name: "Prices", task: "Look up the prices.", wait: true });`,
			"It is open.",
		],
	]);

	const { browser, look, say, tabs } = at;
	const chosen = `document.querySelector("[data-pane-conversation]")`;
	const shows = (title: string) => `document.querySelector("[data-browser-tab]")?.innerText.includes("${title}")`;

	await say("Compare them.", "It is open.");
	await browser.wait(shows("Prices list"));
	assert.match(await browser.evaluate(`${chosen}.innerText`), /Prices/);
	const subagent = await browser.evaluate<string>(`${chosen}.dataset.paneConversation`);
	assert.equal(look("get", "title")["title"], "Orders");
	await browser.screenshot(join(SHOTS, "browser-subagent.png"));

	await browser.click("[data-pane-conversation]");
	await browser.wait(`document.querySelector('[data-pane-conversation-item="1"]')`);
	await browser.click(`[data-pane-conversation-item="1"]`);
	await browser.wait(shows("Orders"));
	assert.deepEqual(await tabs(), ["Orders"]);

	spawnSync("agent-browser", ["--session", `${at.name}-${subagent}`, "close"], { stdio: "ignore" });
	assert.deepEqual(browser.errors, []);
	assert.deepEqual(at.page.server.errors, []);
});
