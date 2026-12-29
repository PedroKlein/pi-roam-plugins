// Guide as people meet it on the page: adding a plugin, playing the demo to its end, and what somebody else may do.
import assert from "node:assert/strict";
import { mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, afterEach, it } from "node:test";
import { BACKGROUND_CONTEXT as context, editor } from "@earendil-works/pi-roam/v1";
import { Things } from "@earendil-works/pi-roam/v1/server";
import {
	BROWSER_SKIP,
	DESKTOP,
	type OpenedPage,
	openPage,
	owner,
	person,
	type TestServer,
} from "@earendil-works/pi-roam/v1/testing";
import { GuideApp } from "../contract.ts";
import { folderOfPlugin } from "./world.ts";

const GUIDE = `/?app=${GuideApp}`;

const temporary = await mkdtemp(join(tmpdir(), "guide-page-"));
process.env["TMPDIR"] = temporary;

after(async () => rm(temporary, { recursive: true, force: true }));

let page: OpenedPage | undefined;

afterEach(async () => {
	await page?.close(context);
	page = undefined;
});

const member = async (server: Pick<TestServer, "host">) => {
	const pi = await server.host.root(async (ctx) => (await ctx.get(Things, {})).pi({}, ctx), context);

	return person(server, { name: "Ben", in: [pi], role: editor }, context);
};

async function opened(plugins: readonly string[], as: Parameters<typeof openPage>[0]["as"] = owner) {
	page = await openPage({ plugins: ["guide", ...plugins].map(folderOfPlugin), as, viewport: DESKTOP }, context);
	const { browser } = page;
	const wait = async (selector: string) => browser.wait(`document.querySelector(${JSON.stringify(selector)})`);

	const press = async (selector: string) => {
		await wait(`${selector}:not(:disabled)`);
		await browser.click(selector);
	};

	return { page, browser, wait, press };
}

it("adds a plugin from the folder beside it", { skip: BROWSER_SKIP }, async () => {
	const { page: at, wait, press } = await opened([]);
	await at.open(GUIDE);
	await wait('[data-plugin="tree"][data-standing="missing"]');
	await press('[data-add="tree"]');
	await wait('[data-plugin="tree"][data-standing="on"]');
});

it("plays the demo, skips what waits, and deletes it", { skip: BROWSER_SKIP }, async () => {
	const { page: at, wait, press } = await opened(["ask", "plan", "guard"]);
	await at.open(GUIDE);
	await press("[data-play-demo]");
	await wait('[data-guide-step="ask"]');
	await wait("[data-ask-send]");
	await press("[data-guide-skip]");
	await wait('[data-guide-step="guard"]');
	await wait("[data-guard-deny]");
	await press("[data-guide-skip]");
	await wait('[data-guide-step="end"]');
	await press("[data-guide-delete]");
	await wait('[data-guide="first"]');

	const ends = Date.now() + 15_000;

	while (Date.now() < ends && (await readdir(temporary)).some((name) => name.startsWith("guide-demo-"))) {
		await new Promise((resolve) => {
			setTimeout(resolve, 200);
		});
	}

	assert.ok(!(await readdir(temporary)).some((name) => name.startsWith("guide-demo-")));
	assert.deepEqual(at.server.errors, []);
});

it("tells somebody who isn't an owner to ask one, and lets them play", { skip: BROWSER_SKIP }, async () => {
	const { page: at, browser, wait, press } = await opened(["plan"], member);
	await at.open(GUIDE);
	await wait('[data-row="tree"]');
	await browser.wait(`document.querySelector('[data-row="tree"]').innerText.includes("Ask an owner to add it")`);
	assert.equal(await browser.evaluate(`document.querySelectorAll("[data-add]").length`), 0);
	await press("[data-play-demo]");
	await wait('[data-guide-step="end"]');
});

it("leaves Pi's own start as it was, with a tile to it", { skip: BROWSER_SKIP }, async () => {
	const { page: at, browser } = await opened([]);
	await at.open("/");
	await browser.wait(`[...document.querySelectorAll("a, button")].some((each) => each.innerText.trim() === "Guide")`);
	assert.equal(await browser.evaluate(`document.querySelector("[data-guide]")`), null);
});

it("opens from the commands on the coding page", { skip: BROWSER_SKIP }, async () => {
	const { page: at, browser, wait } = await opened([]);
	await at.open("/?app=pi.coding.app");
	await wait("[data-coding-sidebar]");

	await browser.evaluate(
		`document.dispatchEvent(new KeyboardEvent("keydown", { key: "k", code: "KeyK", ctrlKey: true, bubbles: true }))`,
	);

	await wait('[role="dialog"] input');
	await browser.type('[role="dialog"] input', "open guide");
	await browser.wait(`document.querySelector('[role="option"]')?.innerText.includes("Open Guide")`);
	await browser.enter();
	await wait('[data-guide="first"]');
});
