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
const INFRA = "github.com/acme/infra";

let folder = "";
let page: OpenedPage | undefined;
let pi: WorkspaceId;
let code: WorkspaceId;
let shop: WorkspaceId;
let hosting: WorkspaceId;

beforeEach(async () => {
	if (BROWSER_SKIP !== false) {
		return;
	}

	folder = await mkdtemp(join(tmpdir(), "places-page-"));

	await place(
		"",
		{
			id: "code",
			kind: "profile",
			name: "Code",
			references: [{ url: "https://status.example.com", name: "Status page", reason: "What is down." }],
		},
		"Small changes.",
	);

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

	await place(
		"hosting",
		{
			id: "hosting",
			kind: "workstream",
			name: "Hosting",
			repos: [INFRA],
			connections: [{ from: INFRA, to: API, kind: "deploys-to", note: "Every merge." }],
		},
		"Ask before touching production.",
	);

	await place("docs", { id: "docs", kind: "workstream", name: "Docs", repos: ["github.com/acme/docs"] }, "Plain.");

	const opened = await openPage({ plugins: [ROOT, TEST_MODEL_PROVIDER], as: owner, viewport: DESKTOP }, context);
	page = opened;

	[pi, code, shop, hosting] = await opened.server.host.root(async (ctx) => {
		const things = await ctx.get(Things, {});
		const store = await ctx.get(PlacesStore, {});
		const root = await things.pi({}, ctx);
		const { workspace } = await importFolder({ folder, parent: root }, { things, store }, ctx);
		const idOf = async (fileId: string) => (await store.byFileId({ fileId }, ctx)) as WorkspaceId;

		return [root, workspace as WorkspaceId, await idOf("shop"), await idOf("hosting")];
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

it("lists the workstreams its repos connect with, whichever side recorded it", { skip: BROWSER_SKIP }, async () => {
	const { browser } = await openShop();
	await browser.wait(shows("infra deploys to api"));
	await press("Hosting");
	await browser.wait(shows("Every merge."));
	await browser.wait(shows("Open Hosting"));
	noErrors();
});

it("connects a workstream by hand and removes it again", { skip: BROWSER_SKIP }, async () => {
	const { browser } = await open(targetPath([pi, code, hosting], { kind: "workspace", workspace: hosting }));
	await press("Connect");
	await browser.wait(`document.querySelector("[role=dialog] input:not([aria-hidden])") !== null`);
	await browser.type("[role=dialog] input:not([aria-hidden])", "Its runbooks");
	await press("Connect");
	await browser.wait(shows("Its runbooks"));
	await browser.wait(`document.querySelector("[role=dialog]") === null`);
	await press("Docs");
	await browser.wait(shows("Connected by hand"));
	await browser.click('button[aria-label="Remove the connection with Docs"]');
	await browser.wait(`!(${shows("Its runbooks")})`);
	noErrors();
});

it("adds a link, opens it in a new tab and removes it again", { skip: BROWSER_SKIP }, async () => {
	const { browser } = await openShop();
	await openLinkSheet();
	await browser.type('[data-field="0"]', "javascript:alert(1)");
	await browser.type('[data-field="1"]', "SHOP tickets");
	await browser.wait(shows("Give an address that starts with"));
	assert.equal(await browser.evaluate(`document.querySelector("[role=dialog] [type=submit]").disabled`), true);
	await browser.click('[role=dialog] button[aria-label="Close"]');
	await browser.wait(`document.querySelector("[role=dialog]") === null`);

	await openLinkSheet();
	await browser.type('[data-field="0"]', "https://tickets.example.com/projects/SHOP");
	await browser.type('[data-field="1"]', "SHOP tickets");
	await browser.type('[data-field="2"]', "What is planned.");
	await browser.click("[role=dialog] [type=submit]");
	await browser.wait(`document.querySelector("[role=dialog]") === null`);
	await browser.wait(shows("What is planned."));

	const link = `document.querySelector('a[href="https://tickets.example.com/projects/SHOP"]')`;
	assert.equal(await browser.evaluate(`${link}.target`), "_blank");
	assert.equal(await browser.evaluate(`${link}.innerText.includes("tickets.example.com")`), true);

	await browser.click('button[aria-label="Remove the link SHOP tickets"]');
	await browser.wait(shows("No links yet."));
	noErrors();
});

it("shows a link about one repo with that repo, in the list and beside the map", { skip: BROWSER_SKIP }, async () => {
	const { browser } = await openShop();
	const site = `[...document.querySelectorAll("[role=option]")].find((o) => o.textContent === "site")`;
	const shown = `[...document.querySelectorAll('ul[aria-label="Links"] a')].some((a) => a.offsetParent !== null && a.href === "https://dash.example.com/site")`;

	await openLinkSheet();
	await browser.type('[data-field="0"]', "https://dash.example.com/site");
	await browser.type('[data-field="1"]', "Site errors");
	await browser.click('[role=dialog] button[aria-label="What it is about"]');
	await browser.wait(`${site} !== undefined`);
	await browser.evaluate(`${site}.click()`);
	await browser.click("[role=dialog] [type=submit]");
	await browser.wait(`document.querySelector("[role=dialog]") === null`);
	await browser.wait(shows("site, dash.example.com"));
	assert.equal(await browser.evaluate(shown), false);

	await press("api");
	await browser.wait(shows("Reads the catalog."));
	assert.equal(await browser.evaluate(shown), false);
	await press("site");
	await browser.wait(shown);

	await press("Map");
	await browser.click(`button[title="${API}"]`);
	await browser.wait(`!(${shown})`);
	await browser.click(`button[title="${SITE}"]`);
	await browser.wait(shown);
	noErrors();
});

it("lists a profile's links in what the sessions below it get", { skip: BROWSER_SKIP }, async () => {
	const { browser } = await openShop();
	await press("References");
	await browser.wait(`document.querySelector('[role=dialog] a[href="https://status.example.com"]') !== null`);
	await browser.wait(shows("What is down."));
	noErrors();
});

it("maps a profile's workstreams, and a workstream's repos with whose they are", { skip: BROWSER_SKIP }, async () => {
	const { browser } = await open(targetPath([pi, code], { kind: "workspace", workspace: code }));
	await press("Map");
	await browser.wait(shows("Workstreams and how they connect"));
	await browser.click('button[title="Hosting"]');
	await browser.wait(shows("To Shop"));
	await browser.wait(shows("Not connected here: Docs"));

	await open(targetPath([pi, code, hosting], { kind: "workspace", workspace: hosting }));
	await press("Map");
	await browser.click(`button[title="${API}"]`);
	await browser.wait(shows("One of the repos of Shop."));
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

/** Opens the sheet that adds a link, its address, name and reason marked `data-field` 0, 1 and 2. */
async function openLinkSheet(): Promise<void> {
	await page?.browser.click('button[aria-label="Add a link"]');
	await page?.browser.wait(`document.querySelectorAll("[role=dialog] input:not([aria-hidden])").length === 3`);

	await page?.browser.evaluate(
		`document.querySelectorAll("[role=dialog] input:not([aria-hidden])").forEach((e, i) => { e.dataset.field = String(i); })`,
	);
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
