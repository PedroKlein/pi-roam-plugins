import assert from "node:assert/strict";
import { join } from "node:path";
import { it } from "node:test";
import { BACKGROUND_CONTEXT as context } from "@earendil-works/pi-roam/v1";
import { Things } from "@earendil-works/pi-roam/v1/server";
import { BROWSER_SKIP, DESKTOP, openPage, owner, SHOTS } from "@earendil-works/pi-roam/v1/testing";
import { PLUGINS, world } from "./world.ts";

it("shows and changes a gateway on its Settings page", { skip: BROWSER_SKIP }, async (t) => {
	const page = await openPage({ plugins: PLUGINS, as: owner, viewport: DESKTOP }, context);
	t.after(async () => page.close(context));
	const { browser } = page;
	const w = await world(t, page.server);
	const pi = await page.server.host.root(async (ctx) => (await ctx.get(Things, {})).pi({}, ctx), context);

	await w.gatewayAs(async (ref, ctx) => {
		await ref.rest({ provider: w.second.provider }, ctx);
	});

	await page.open(`/w/${pi}/${w.home}/t/${w.gateway}/settings`);

	await browser.wait(
		`document.querySelector('[data-gateway-alias="heavy-1"]')?.innerText.includes("Model first-large → Model second-large")`,
	);

	await browser.wait(
		`document.querySelector('[data-gateway-provider="second"]')?.innerText.includes("Rested by hand")`,
	);

	await browser.screenshot(join(SHOTS, "gateway.png"));

	await browser.click('button[data-gateway-provider="second"]');
	await browser.settled('[role="dialog"]');
	await browser.screenshot(join(SHOTS, "gateway-provider.png"));
	await browser.escape();
	await browser.wait(`document.querySelector('[role="dialog"]') === null`);

	await browser.type("input[data-gateway-add-alias]", "light-1");
	await browser.enter();
	await browser.settled('[role="dialog"]');
	await browser.screenshot(join(SHOTS, "gateway-alias.png"));

	await browser.click('[role="dialog"] button[data-gateway-model="first"]');

	await browser.wait(
		`[...document.querySelectorAll('[role^="menuitem"]')].some((item) => item.innerText === "Model first-small")`,
	);

	await browser.evaluate(
		`[...document.querySelectorAll('[role^="menuitem"]')].find((item) => item.innerText === "Model first-small").click()`,
	);

	await browser.wait(
		`document.querySelector('[data-gateway-alias="light-1"]').innerText.includes("Model first-small")`,
	);

	assert.equal((await (await w.session("light-1")).ask("Hi")).model, "first-small");
	assert.deepEqual(browser.errors, []);
	assert.deepEqual(page.server.errors, []);
});
