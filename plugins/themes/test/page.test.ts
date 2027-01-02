// The plugin on a real page, over a state folder switched as the themes CLI does it (a new link renamed over
// `current`).
import assert from "node:assert/strict";
import { mkdir, mkdtemp, rename, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, afterEach, before, beforeEach, it } from "node:test";
import { fileURLToPath } from "node:url";
import { BACKGROUND_CONTEXT as context } from "@earendil-works/pi-roam/v1";
import {
	BROWSER_SKIP,
	DESKTOP,
	type OpenedPage,
	type OpenPageOptions,
	openPage,
	owner,
	person,
} from "@earendil-works/pi-roam/v1/testing";
import { themeFile } from "./theme.ts";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const CANVAS = `getComputedStyle(document.documentElement).getPropertyValue("--semantic-color-background-canvas")`;

const stateHome = process.env["XDG_STATE_HOME"];
let state: string;
let page: OpenedPage | undefined;

before(async () => {
	state = await mkdtemp(join(tmpdir(), "themes-page-"));
	process.env["XDG_STATE_HOME"] = state;
	await makeTheme("night", themeFile({ bg: "#101020" }));
	await makeTheme("forest", themeFile({ bg: "#102010" }));
	await makeTheme("broken", "{");
});

beforeEach(async () => {
	await switchTo("night");
});

afterEach(async () => {
	await page?.close(context);
	page = undefined;
});

after(async () => {
	if (stateHome === undefined) {
		delete process.env["XDG_STATE_HOME"];
	} else {
		process.env["XDG_STATE_HOME"] = stateHome;
	}

	await rm(state, { recursive: true, force: true });
});

async function makeTheme(name: string, file: string): Promise<void> {
	await mkdir(join(state, name));
	await writeFile(join(state, name, "theme.json"), file);
}

async function switchTo(name: string, folder = join(state, "themes")): Promise<void> {
	const link = join(folder, "current.tmp");
	await mkdir(folder, { recursive: true });
	await symlink(join(state, name), link);
	await rename(link, join(folder, "current"));
}

async function open(as: OpenPageOptions["as"]): Promise<OpenedPage> {
	page = await openPage({ plugins: [ROOT], as, viewport: DESKTOP }, context);
	await page.open("/");

	return page;
}

it("draws the active theme and follows a switch", { skip: BROWSER_SKIP }, async () => {
	const { browser, server } = await open(owner);
	await browser.wait(`${CANVAS} === "#101020"`);
	await switchTo("forest");
	await browser.wait(`${CANVAS} === "#102010"`);
	assert.deepEqual(browser.errors, []);
	assert.deepEqual(server.errors, []);
});

it("draws the last theme before a reload connects", { skip: BROWSER_SKIP }, async () => {
	const { browser } = await open(owner);
	await browser.wait(`${CANVAS} === "#101020"`);

	await browser.call("Page.addScriptToEvaluateOnNewDocument", {
		source: `new MutationObserver((_, seen) => {
			if (document.body) { seen.disconnect(); window.firstCanvas = ${CANVAS}; }
		}).observe(document, { childList: true, subtree: true });`,
	});

	await browser.reload();
	await browser.wait("window.firstCanvas !== undefined");
	assert.equal(await browser.evaluate("window.firstCanvas"), "#101020");
});

it("goes back to Pi's own colours when the theme can't be read", { skip: BROWSER_SKIP }, async () => {
	const { browser } = await open(owner);
	await browser.wait(`${CANVAS} === "#101020"`);
	await switchTo("broken");
	await browser.wait(`document.documentElement.style.length === 0`);
	assert.equal(await browser.evaluate("localStorage.getItem('pedroklein.themes.remembered')"), null);
});

it("leaves Pi's own colours to someone who isn't the owner", { skip: BROWSER_SKIP }, async () => {
	const { browser } = await open(async (server) => person(server, { name: "Ann" }, context));
	await browser.wait(`document.body.innerText.trim() !== ""`);
	assert.equal(await browser.evaluate("document.documentElement.style.length"), 0);
});

it("keeps Pi's own colours until the themes CLI is first used", { skip: BROWSER_SKIP }, async () => {
	const none = await mkdtemp(join(tmpdir(), "themes-none-"));
	process.env["XDG_STATE_HOME"] = none;

	try {
		const { browser, server } = await open(owner);
		await browser.wait(`document.body.innerText.trim() !== ""`);
		assert.equal(await browser.evaluate("document.documentElement.style.length"), 0);
		await switchTo("night", join(none, "themes"));
		await browser.wait(`${CANVAS} === "#101020"`);
		assert.deepEqual(server.errors, []);
	} finally {
		process.env["XDG_STATE_HOME"] = state;
		await rm(none, { recursive: true, force: true });
	}
});
