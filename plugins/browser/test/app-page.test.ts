// The owners' choice of the agents' browser app, in Global's Settings under This Pi.
import assert from "node:assert/strict";
import { join } from "node:path";
import { it } from "node:test";
import { fileURLToPath } from "node:url";
import { BACKGROUND_CONTEXT as context } from "@earendil-works/pi-roam/v1";
import { Things } from "@earendil-works/pi-roam/v1/server";
import { BROWSER_SKIP, DESKTOP, openPage, owner, SHOTS } from "@earendil-works/pi-roam/v1/testing";

const ROOT = fileURLToPath(new URL("../", import.meta.url));

it("shows the owners the agents' browser app in This Pi", { skip: BROWSER_SKIP }, async (t) => {
	const page = await openPage({ plugins: [ROOT], as: owner, viewport: { ...DESKTOP, height: 1400 } }, context);
	t.after(async () => page.close(context));
	const { browser } = page;
	const pi = await page.server.host.root(async (ctx) => (await ctx.get(Things, {})).pi({}, ctx), context);

	await page.open(`/w/${pi}/settings`);
	await browser.wait(`document.querySelector("[data-browser-app]")?.innerText.includes("Chrome for Testing")`);
	await browser.evaluate(`document.querySelector("[data-browser-app]").scrollIntoView({ block: "center" })`);
	await browser.screenshot(join(SHOTS, "browser-app-row.png"));

	assert.match(
		await browser.evaluate<string>(`document.querySelector("[data-browser-app]").innerText`),
		/Agents’ browser app/,
	);

	assert.deepEqual(browser.errors, []);
	assert.deepEqual(page.server.errors, []);
});
