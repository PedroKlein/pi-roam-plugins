import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { it, type TestContext } from "node:test";
import { BACKGROUND_CONTEXT as context } from "@earendil-works/pi-roam/v1";
import { Things } from "@earendil-works/pi-roam/v1/server";
import {
	BROWSER_SKIP,
	DESKTOP,
	ids,
	type OpenPageOptions,
	openPage,
	owner,
	PHONE,
	SHOTS,
} from "@earendil-works/pi-roam/v1/testing";
import { fails, HEAVY, PLUGINS, world } from "./world.ts";

async function gateway(t: TestContext, look: Pick<OpenPageOptions, "viewport" | "colorScheme">) {
	const page = await openPage({ plugins: PLUGINS, as: owner, ...look }, context);
	t.after(async () => page.close(context));
	const w = await world(t, page.server);
	const pi = await page.server.host.root(async (ctx) => (await ctx.get(Things, {})).pi({}, ctx), context);
	const at = `/w/${pi}/${w.home}/t/${w.gateway}`;
	const { browser } = page;

	const says = async (selector: string, text: string) =>
		browser.wait(`document.querySelector(${JSON.stringify(selector)})?.innerText.includes(${JSON.stringify(text)})`);

	const cell = (alias: string, provider: string) => `[data-gateway-row="${alias}"] [data-gateway-cell="${provider}"]`;

	const sheetClosed = async () => browser.wait(`document.querySelector('[role="dialog"]') === null`);

	const shot = async (name: string) => {
		await browser.wait("document.getAnimations().length === 0");

		return browser.screenshot(join(SHOTS, `gateway-${name}.png`));
	};

	const tab = async (name: "aliases" | "providers") => {
		await browser.settled(`[data-gateway-tab="${name}"]`);
		await browser.click(`[data-gateway-tab="${name}"]`);
	};

	return { page, browser, w, at, says, cell, tab, sheetClosed, shot };
}

it("shows who answers each alias, and why a provider rests", { skip: BROWSER_SKIP }, async (t) => {
	const { page, browser, w, at, says, cell, tab } = await gateway(t, { viewport: DESKTOP });
	w.first.answer = fails(402, "Monthly budget used up");

	await page.open(at);
	await says('[data-gateway-row="heavy-1"] [data-gateway-now]', "Model first-large on first");
	await says(cell("heavy-1", "first"), "Answering");
	await says(cell("heavy-1", "second"), "Ready");

	assert.equal((await (await w.session()).ask("Hi")).model, "second-large");

	await says('[data-gateway-row="heavy-1"] [data-gateway-now]', "Model second-large on second");
	await says(cell("heavy-1", "first"), "Resting until");
	await says("[data-gateway-page]", "Everything still has an answer.");

	await tab("providers");
	await says('[data-gateway-provider="first"]', "Hit its limit: Monthly budget used up");
	await browser.click('[data-gateway-rest="first"]');
	await says('[data-gateway-provider="first"]', "Goes first");
	assert.deepEqual(browser.errors, []);
});

it("changes the gateway from its page", { skip: BROWSER_SKIP }, async (t) => {
	const { page, browser, w, at, says, cell, tab, sheetClosed, shot } = await gateway(t, { viewport: DESKTOP });
	await page.open(at);
	await tab("providers");
	await says('[data-gateway-provider="first"]', "Goes first");

	const { x, y, width, height } = await browser.box('[data-gateway-provider="first"]');
	await browser.drag('[data-gateway-grip="second"]', x + width / 2, y + height / 2);
	await says('[data-gateway-provider="second"]', "Goes first");

	await browser.evaluate(`document.querySelector('[data-gateway-grip="second"]').focus()`);
	await browser.call("Input.dispatchKeyEvent", { type: "keyDown", key: "ArrowDown", code: "ArrowDown" });
	await says('[data-gateway-provider="first"]', "Goes first");

	await browser.click('[data-gateway-pin="second"]');
	await says('[data-gateway-provider="second"]', "Pinned, goes first");

	await browser.click('[data-gateway-open="second"]');
	await browser.settled('[role="dialog"]');
	await shot("provider");
	await browser.call("Input.dispatchKeyEvent", { type: "keyDown", key: "Escape", code: "Escape" });
	await sheetClosed();

	await tab("aliases");
	await says('[data-gateway-row="heavy-1"] [data-gateway-now]', "Model second-large on second");
	await browser.click("[data-gateway-add]");
	await browser.settled('[role="dialog"]');
	await browser.type("input[data-gateway-add-alias]", "light-1");
	await browser.enter();
	await sheetClosed();
	await browser.click('[data-gateway-alias="light-1"]');
	await browser.click('[data-gateway-row="light-1"] [data-gateway-more]');
	await browser.settled('[data-gateway-choice="first"]');
	await browser.click('[data-gateway-choice="first"]');
	await browser.settled('[role="dialog"] input');
	await browser.type('[role="dialog"] input', "small");
	await browser.wait(`document.querySelectorAll('[role="dialog"] [data-gateway-model]').length === 1`);
	await shot("models");
	await browser.click(`[role="dialog"] [data-gateway-model="${w.first.small}"]`);
	await sheetClosed();
	await says(cell("light-1", "first"), "Answering");
	assert.equal((await (await w.session("light-1")).ask("Hi")).model, "first-small");
	assert.deepEqual(browser.errors, []);
	assert.deepEqual(page.server.errors, []);
});

for (const look of [{ viewport: DESKTOP }, { viewport: PHONE, colorScheme: "dark" }] as const) {
	const on = look.viewport === PHONE ? "phone" : "desktop";

	it(`fits nine providers and eight aliases on a ${on}`, { skip: BROWSER_SKIP }, async (t) => {
		const { page, browser, w, at, says, tab, shot } = await gateway(t, look);
		const names = ["Work", "Personal", "Copilot", "OpenRouter", "Bedrock", "Vertex", "Groq"];
		const made = await Promise.all(names.map(async (name) => w.endpoint(name)));
		const providers = [w.first, w.second, ...made];
		const aliases = ["heavy-2", "medium-1", "medium-2", "light-1", "light-2", "vision-1", "long-1"];

		await w.gatewayAs(async (ref, ctx) => {
			for (const [place, { provider, small }] of providers.entries()) {
				await ref.setModel({ alias: HEAVY, provider, model: small }, ctx);

				for (const alias of aliases.filter((_, nth) => (place + nth) % 3 === 0)) {
					await ref.setModel({ alias: ids.model(alias), provider, model: small }, ctx);
				}
			}

			await ref.rest({ provider: w.first.provider }, ctx);
		});

		const fits = async () =>
			browser.evaluate(
				`document.documentElement.scrollWidth <= innerWidth && document.querySelector("[data-gateway-page]").scrollWidth <= document.querySelector("[data-gateway-page]").clientWidth`,
			);

		await page.open(at);
		await says('[data-gateway-row="long-1"]', "Model");
		await says('[data-gateway-row="heavy-1"]', "Groq");
		assert.equal(await fits(), true);
		await shot(`aliases-${on}`);

		await tab("providers");
		await says('[data-gateway-provider="Groq"]', "Ready");
		assert.equal(await fits(), true);
		await shot(`providers-${on}`);
		assert.deepEqual(browser.errors, []);
	});
}

it("leads from its Settings page to its own page", { skip: BROWSER_SKIP }, async (t) => {
	const { page, browser, at, says, cell } = await gateway(t, { viewport: DESKTOP });
	await page.open(`${at}/settings`);
	await browser.settled("[data-gateway-settings] a");
	await browser.click("[data-gateway-settings] a");
	await says(cell("heavy-1", "first"), "Answering");
	assert.deepEqual(browser.errors, []);
});

it("keeps the gateway in a file chosen on its page", { skip: BROWSER_SKIP }, async (t) => {
	const folder = await mkdtemp(join(tmpdir(), "gateway-file-"));
	t.after(async () => rm(folder, { recursive: true, force: true }));
	const path = join(folder, "gateway.json");
	const { page, browser, at, says, tab, sheetClosed, shot } = await gateway(t, { viewport: DESKTOP });
	await page.open(at);
	await says("[data-gateway-file]", "Settings file");
	await browser.click("[data-gateway-file]");
	await browser.settled('[role="dialog"]');
	await browser.type("input[data-gateway-file-path]", path);
	await shot("file");
	await browser.enter();
	await sheetClosed();
	await says("[data-gateway-file]", path);

	const file = JSON.parse(await readFile(path, "utf8")) as { order: string[] };
	assert.deepEqual(file.order, ["first", "second"]);
	await writeFile(path, JSON.stringify({ ...file, order: ["second", "Groq", "first"] }));
	await tab("providers");
	await says('[data-gateway-provider="second"]', "Goes first");
	await says("[data-gateway-page]", "not on this Pi: Groq");
	await shot("file-page");

	await writeFile(path, "{");
	await says("[data-gateway-page]", "The settings file can't be used");
	assert.deepEqual(browser.errors, []);
	assert.deepEqual(page.server.errors, []);
});
