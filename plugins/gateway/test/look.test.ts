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
	type OpenPageOptions,
	openPage,
	owner,
	PHONE,
	SHOTS,
} from "@earendil-works/pi-roam/v1/testing";
import { fails, PLUGINS, world } from "./world.ts";

async function board(t: TestContext, look: Pick<OpenPageOptions, "viewport" | "colorScheme">) {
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

	const shot = async (name: string) => browser.screenshot(join(SHOTS, `gateway-${name}.png`));

	return { page, browser, w, at, says, cell, sheetClosed, shot };
}

it("shows who answers each alias, and why a provider rests", { skip: BROWSER_SKIP }, async (t) => {
	const { page, browser, w, at, says, cell, shot } = await board(t, { viewport: DESKTOP });
	w.first.answer = fails(402, "Monthly budget used up");

	await page.open(at);
	await says(cell("heavy-1", "first"), "Answering");
	await says(cell("heavy-1", "second"), "Next");

	assert.equal((await (await w.session()).ask("Hi")).model, "second-large");

	await says(cell("heavy-1", "second"), "Answering");
	await says(cell("heavy-1", "first"), "Resting");
	await says('[data-gateway-provider="first"]', "Hit its limit: Monthly budget used up");
	await shot("board");

	await browser.click('[data-gateway-rest="first"]');
	await says(cell("heavy-1", "first"), "Answering");
	assert.deepEqual(browser.errors, []);
});

it("changes the gateway from its board", { skip: BROWSER_SKIP }, async (t) => {
	const { page, browser, w, at, says, cell, sheetClosed, shot } = await board(t, { viewport: DESKTOP });
	await page.open(at);
	await says(cell("heavy-1", "first"), "Answering");

	const { x, y, width, height } = await browser.box('[data-gateway-provider="first"]');
	await browser.drag('[data-gateway-grip="second"]', x + width / 2, y + height / 2);
	await says('[data-gateway-provider="second"]', "1. second");
	await says(cell("heavy-1", "second"), "Answering");

	await browser.evaluate(`document.querySelector('[data-gateway-grip="second"]').focus()`);
	await browser.call("Input.dispatchKeyEvent", { type: "keyDown", key: "ArrowRight", code: "ArrowRight" });
	await says('[data-gateway-provider="first"]', "1. first");

	await browser.click('[data-gateway-pin="second"]');
	await says('[data-gateway-provider="second"]', "Pinned, goes first");
	await says(cell("heavy-1", "second"), "Answering");

	await browser.type("input[data-gateway-add-alias]", "light-1");
	await browser.enter();
	await says(cell("light-1", "first"), "Choose a model");
	await browser.click(cell("light-1", "first"));
	await browser.settled('[role="dialog"]');
	await browser.type('[role="dialog"] input', "small");
	await browser.wait(`document.querySelectorAll('[role="dialog"] [data-gateway-model]').length === 1`);
	await shot("models");
	await browser.click(`[role="dialog"] [data-gateway-model="${w.first.small}"]`);
	await sheetClosed();
	await says(cell("light-1", "first"), "Answering");
	assert.equal((await (await w.session("light-1")).ask("Hi")).model, "first-small");

	await browser.click('[data-gateway-provider="second"] button:not([data-gateway-grip])');
	await browser.settled('[role="dialog"]');
	await shot("provider");
	assert.deepEqual(browser.errors, []);
	assert.deepEqual(page.server.errors, []);
});

it("stands each alias's providers under it on a phone", { skip: BROWSER_SKIP }, async (t) => {
	const { page, browser, w, at, says, cell, shot } = await board(t, { viewport: PHONE, colorScheme: "dark" });

	await w.gatewayAs(async (ref, ctx) => {
		await ref.rest({ provider: w.first.provider }, ctx);
	});

	await page.open(at);
	await says(cell("heavy-1", "second"), "Answering");
	await says('[data-gateway-provider="first"]', "Rested by hand");
	assert.equal(await browser.evaluate("document.documentElement.scrollWidth <= innerWidth"), true);
	await shot("phone");
	assert.deepEqual(browser.errors, []);
});

it("leads from its Settings page to the board", { skip: BROWSER_SKIP }, async (t) => {
	const { page, browser, at, says, cell, shot } = await board(t, { viewport: DESKTOP });
	await page.open(`${at}/settings`);
	await browser.settled("[data-gateway-settings] a");
	await shot("settings");
	await browser.click("[data-gateway-settings] a");
	await says(cell("heavy-1", "first"), "Answering");
	assert.deepEqual(browser.errors, []);
});

it("keeps the gateway in a file chosen on the board", { skip: BROWSER_SKIP }, async (t) => {
	const folder = await mkdtemp(join(tmpdir(), "gateway-file-"));
	t.after(async () => rm(folder, { recursive: true, force: true }));
	const path = join(folder, "gateway.json");
	const { page, browser, at, says, sheetClosed, shot } = await board(t, { viewport: DESKTOP });
	await page.open(at);
	await says("[data-gateway-file]", "None");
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
	await says('[data-gateway-provider="second"]', "1. second");
	await says("[data-gateway-board]", "not on this Pi: Groq");
	await shot("file-board");

	await writeFile(path, "{");
	await says("[data-gateway-board]", "The settings file can't be used");
	assert.deepEqual(browser.errors, []);
	assert.deepEqual(page.server.errors, []);
});
