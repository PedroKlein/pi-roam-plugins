// The sheet that adds a repo to a workstream, with another plugin that offers some.
import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, it } from "node:test";
import { fileURLToPath } from "node:url";
import {
	BACKGROUND_CONTEXT as context,
	editor,
	Workspace,
	type WorkspaceId,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import { ThisDevice } from "@earendil-works/pi-roam/v1/environments";
import { makeWorkspace, OneThing, Things } from "@earendil-works/pi-roam/v1/server";
import {
	BROWSER_SKIP,
	DESKTOP,
	type OpenedPage,
	openPage,
	owner,
	type PagePerson,
	person,
	SHOTS,
	type TestServer,
	targetPath,
} from "@earendil-works/pi-roam/v1/testing";
import { Workstream } from "../contract.ts";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const SOURCES = fileURLToPath(new URL("../../../testing/repo-sources/", import.meta.url));
const LOGIN_SHELL = process.env["SHELL"];
const SEARCH = '[role=dialog] input[aria-label="Search, or paste a repo URL"]';

let folder = "";
let page: OpenedPage;

afterEach(async () => {
	if (BROWSER_SKIP === false) {
		await page.close(context);
		process.env["SHELL"] = LOGIN_SHELL;
		await rm(folder, { recursive: true, force: true });
	}
});

it("offers the repos of other plugins next to those on this machine", { skip: BROWSER_SKIP }, async () => {
	await openSheet("owner");
	await page.browser.wait(shows("On this device"));
	assert.equal(await page.browser.evaluate(shows("Northwind GitHub")), false);
	const asked = await readFile(join(folder, "asked"), "utf8");
	await page.browser.type(SEARCH, "payments");
	await page.browser.wait(shows("Northwind GitHub"));
	await page.browser.wait(shows("Northwind GitLab can't be searched now: the server doesn't answer"));
	assert.deepEqual(await headings(), ["On this device", "Northwind GitHub"]);
	assert.deepEqual(await rows(), ["payments-docs", "payments-api", "payments-web"]);
	assert.equal(await page.browser.evaluate(shows("Search my GitHub repos")), true);
	assert.equal(await readFile(join(folder, "asked"), "utf8"), asked, "typing starts no login shell");
	await page.browser.screenshot(join(SHOTS, "places-add-repo.png"));
	await add("payments-api");
	await page.browser.wait(onPage("payments-api"));
	noErrors();
});

it("offers only the repos of other plugins to an Editor without This device", { skip: BROWSER_SKIP }, async () => {
	await openSheet("editor");
	await page.browser.type(SEARCH, "ledger");
	await page.browser.wait(shows("Nothing found."));
	assert.deepEqual(await headings(), []);
	await page.browser.evaluate(`document.querySelector(${JSON.stringify(SEARCH)}).select()`);
	await page.browser.call("Input.insertText", { text: "payments" });
	await page.browser.wait(shows("Northwind GitHub"));
	assert.deepEqual(await headings(), ["Northwind GitHub"]);
	assert.deepEqual(await rows(), ["payments-api", "payments-web"]);
	assert.equal(await page.browser.evaluate(shows("Search my GitHub repos")), false);
	await page.browser.screenshot(join(SHOTS, "places-add-repo-editor.png"));
	await add("payments-web");
	await page.browser.wait(onPage("payments-web"));
	noErrors();
});

it("adds a pasted URL without cloning for an Editor without This device", { skip: BROWSER_SKIP }, async () => {
	await openSheet("editor");
	await page.browser.type(SEARCH, "https://github.com/northwind/ledger");
	await page.browser.wait(shows("Add this URL"));
	await page.browser.evaluate(`${button("Add this URL")}.click()`);
	await page.browser.wait(onPage("ledger"));
	noErrors();
});

async function openSheet(as: "owner" | "editor"): Promise<void> {
	folder = await mkdtemp(join(tmpdir(), "places-add-"));
	const docs = join(folder, "payments-docs");
	await mkdir(docs);

	await writeFile(
		join(folder, "shell"),
		`#!/bin/sh\necho list >> "${folder}/asked"\necho '[{ "path": "github.com/northwind/payments-docs", "fullPath": "${docs}" }]'\n`,
		{ mode: 0o755 },
	);

	process.env["SHELL"] = join(folder, "shell");
	let path: WorkspaceId[] = [];

	const signIn = async (server: TestServer): Promise<PagePerson> => {
		const who = await owner(server, context);
		path = await makeShop(server, who);

		return as === "owner" ? who : editorWithoutDevice(server, path);
	};

	page = await openPage({ plugins: [ROOT, SOURCES], as: signIn, viewport: DESKTOP }, context);
	const [pi, shop] = path;
	assert.ok(pi !== undefined && shop !== undefined);
	await page.open(targetPath([pi, shop], { kind: "workspace", workspace: shop }));
	await page.browser.wait(`${button("Add")} !== undefined`);
	await page.browser.evaluate(`${button("Add")}.click()`);
	await page.browser.wait(`document.querySelector(${JSON.stringify(SEARCH)}) !== null`);
}

async function makeShop(server: TestServer, who: PagePerson): Promise<WorkspaceId[]> {
	return server.host.root(async (ctx) => {
		const things = await ctx.get(Things, {});
		const pi = await things.pi({}, ctx);
		const by = { kind: "person", person: who.person } as const;
		const input = { repos: ["github.com/northwind/storefront"] };
		const made = await makeWorkspace(things, Workstream, { workspace: pi, name: "New checkout", input, by }, ctx);

		return [pi, made.workspace];
	}, context);
}

async function editorWithoutDevice(server: TestServer, [pi, shop]: WorkspaceId[]): Promise<PagePerson> {
	assert.ok(pi !== undefined && shop !== undefined);
	const ana = await person(server, { name: "Ana", in: [shop], role: editor }, context);

	await server.host.root(async (ctx) => {
		const thing = (await ctx.get(OneThing, { kind: ThisDevice.name })).thing.value;
		const share = withTicks(await ctx.get(Workspace, { workspace: pi }), "share");
		await share?.setRole({ party: { kind: "person", person: ana.person }, role: "none", thing }, ctx);
	}, context);

	return ana;
}

async function add(repo: string): Promise<void> {
	await page.browser.evaluate(`${row(repo)}.querySelector("button").click()`);
}

const headings = async (): Promise<readonly string[]> =>
	page.browser.evaluate(`[...document.querySelectorAll("[role=dialog] h3")].map((h) => h.innerText)`);

const rows = async (): Promise<readonly string[]> =>
	page.browser.evaluate(`[...document.querySelectorAll("[role=dialog] li strong")].map((r) => r.innerText)`);

const button = (label: string): string =>
	`[...document.querySelectorAll("button")].find((b) => b.innerText.trim() === ${JSON.stringify(label)})`;

const row = (repo: string): string =>
	`[...document.querySelectorAll("[role=dialog] li")].find((r) => r.innerText.startsWith(${JSON.stringify(repo)}))`;

const onPage = (repo: string): string =>
	`[...document.querySelectorAll("strong")].some((r) => r.innerText === ${JSON.stringify(repo)} && r.closest("[role=dialog]") === null)`;

const shows = (text: string): string => `document.body.innerText.includes(${JSON.stringify(text)})`;

function noErrors(): void {
	assert.deepEqual(page.browser.errors, []);
	assert.deepEqual(page.server.errors, []);
}
