// A profile's and a workstream's page as a person meets them, on a real server with a scripted model.
import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, it } from "node:test";
import { fileURLToPath } from "node:url";
import { BACKGROUND_CONTEXT as context, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import { Things } from "@earendil-works/pi-roam/v1/server";
import {
	BROWSER_SKIP,
	DESKTOP,
	type OpenedPage,
	openPage,
	owner,
	PHONE,
	SHOTS,
	TEST_MODEL_PROVIDER,
	targetPath,
	testModelProvider,
} from "@earendil-works/pi-roam/v1/testing";
import { importFolder } from "../src/files.ts";
import { PlacesStore } from "../src/store.ts";

const ROOT = fileURLToPath(new URL("../", import.meta.url));

const API = "github.com/acme/api";
const SITE = "github.com/acme/site";

let folder = "";
let page: OpenedPage | undefined;
let pi: WorkspaceId;
let code: WorkspaceId;
let shop: WorkspaceId;

beforeEach(async () => {
	if (BROWSER_SKIP !== false) {
		return;
	}

	folder = await mkdtemp(join(tmpdir(), "places-page-"));

	await place("", { id: "code", kind: "profile", name: "Code" }, "Small changes.");

	await place(
		"shop",
		{
			id: "shop",
			kind: "workstream",
			name: "Shop",
			repos: [API, SITE],
			connections: [{ from: SITE, to: API, kind: "consumes", note: "Reads the catalog." }],
		},
		"Ask before a release.",
	);

	const opened = await openPage({ plugins: [ROOT, TEST_MODEL_PROVIDER], as: owner, viewport: DESKTOP }, context);
	page = opened;

	[pi, code, shop] = await opened.server.host.root(async (ctx) => {
		const things = await ctx.get(Things, {});
		const store = await ctx.get(PlacesStore, {});
		const root = await things.pi({}, ctx);
		const { workspace } = await importFolder({ folder, parent: root }, { things, store }, ctx);
		const workstream = (await store.all({}, ctx)).find((row) => row.kind === "workstream");
		assert.ok(workstream);

		return [root, workspace as WorkspaceId, workstream.workspace as WorkspaceId];
	}, context);

	await testModelProvider(opened.server, { workspace: code, by: opened.as, script: ["The cart works."] }, context);
});

afterEach(async () => {
	await page?.close(context);
	page = undefined;
	await rm(folder, { recursive: true, force: true });
});

it("starts a session from a workstream's page", { skip: BROWSER_SKIP }, async () => {
	const { browser } = await openShop();
	await browser.type('[data-coding-start-composer] [contenteditable="true"]', "Check the cart.");
	await browser.click('[data-coding-start-composer] button[aria-label="Send"]');
	await browser.wait(shows("The cart works."));
	noErrors();
});

it("edits a workstream's memory and connections in place", { skip: BROWSER_SKIP }, async () => {
	const { browser } = await openShop();
	assert.equal(await browser.evaluate(`document.querySelectorAll("[role=tab]").length`), 0);

	await press("Edit");
	await typeMemory("# Decisions");
	await press("Done");
	await browser.wait(`[...document.querySelectorAll("h1")].some((h) => h.textContent === "Decisions")`);

	await press("api");
	await browser.wait(shows("Consumed by site"));
	await browser.wait(shows("Reads the catalog."));
	await press("Map");
	await browser.wait(`document.querySelectorAll("button[title]").length === 2`);
	await browser.screenshot(join(SHOTS, "places-map.png"));
	await browser.click('button[aria-label^="Remove the connection"]');
	await browser.wait(shows("No connections."));
	noErrors();
});

it("shows what sessions get, level by level", { skip: BROWSER_SKIP }, async () => {
	const { browser } = await openShop();
	await browser.wait(shows("Code, then Shop"));
	await press("Instructions");
	await browser.wait(`document.querySelector("[role=dialog]") !== null`);

	const text = await browser.evaluate<string>(`document.querySelector("[role=dialog]").innerText`);
	assert.ok(text.indexOf("Small changes.") < text.indexOf("Ask before a release."));
	noErrors();
});

it("lists a profile's workstreams and makes one by name", { skip: BROWSER_SKIP }, async () => {
	const { browser } = await open(targetPath([pi, code], { kind: "workspace", workspace: code }));
	await browser.wait(shows("2 repos"));
	await browser.screenshot(join(SHOTS, "places-profile.png"));
	assert.equal(await browser.evaluate(shows("Memory")), false);

	await press("New workstream");
	await browser.type("[role=dialog] input", "Billing");
	await press("Create");
	await browser.wait(shows("Workstream in Code"));
	await browser.wait(`[...document.querySelectorAll("h1")].some((h) => h.textContent === "Billing")`);
	noErrors();
});

it("fits a phone, without the map", { skip: BROWSER_SKIP }, async () => {
	const { browser } = await openShop();
	await browser.size(PHONE);
	await browser.wait(`document.querySelector("main, body").clientWidth < 500`);

	assert.equal(
		await browser.evaluate(
			`[...document.querySelectorAll("button")].some((b) => b.textContent === "Map" && b.offsetParent !== null)`,
		),
		false,
	);

	assert.equal(await browser.evaluate(`document.documentElement.scrollWidth <= innerWidth`), true);
	await browser.screenshot(join(SHOTS, "places-phone.png"));
	noErrors();
});

async function place(at: string, file: object, instructions: string): Promise<void> {
	await mkdir(join(folder, at), { recursive: true });
	await writeFile(join(folder, at, "place.json"), JSON.stringify(file));
	await writeFile(join(folder, at, "instructions.md"), instructions);
}

async function open(path: string): Promise<OpenedPage> {
	assert.ok(page);
	await page.open(path);
	await page.browser.wait(shows("What sessions get"));

	return page;
}

async function openShop(): Promise<OpenedPage> {
	return open(targetPath([pi, code, shop], { kind: "workspace", workspace: shop }));
}

const shows = (text: string): string => `document.body.innerText.includes(${JSON.stringify(text)})`;

/** Clicks the visible button whose text starts with `label`. */
async function press(label: string): Promise<void> {
	const found = `[...document.querySelectorAll("button")].filter((b) => b.offsetParent !== null && !b.disabled && b.textContent.startsWith(${JSON.stringify(label)})).at(-1)`;
	await page?.browser.wait(`${found} !== undefined`);
	await page?.browser.evaluate(`${found}.click()`);
}

/** Types in the memory's shared editor, which lives in a shadow root. */
async function typeMemory(text: string): Promise<void> {
	const editor = `[...document.querySelectorAll("*")].map((e) => e.shadowRoot?.querySelector('[contenteditable="true"]')).find((e) => e)`;
	await page?.browser.wait(editor);
	await page?.browser.evaluate(`${editor}.focus()`);
	await page?.browser.call("Input.insertText", { text });
}

function noErrors(): void {
	assert.deepEqual(page?.browser.errors, []);
	assert.deepEqual(page.server.errors, []);
}
