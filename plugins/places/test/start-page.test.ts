// Where a session started from a workstream's page works: the repo its message names, or the one the person picks.
import assert from "node:assert/strict";
import { mkdir, mkdtemp, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, it } from "node:test";
import { fileURLToPath } from "node:url";
import { BACKGROUND_CONTEXT as context, idOf, ThingsList, until, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import { makeWorkspace, Things } from "@earendil-works/pi-roam/v1/server";
import { AgentKind } from "@earendil-works/pi-roam/v1/sessions";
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
import { Workstream } from "../contract.ts";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const FIELD = '[contenteditable="true"]';
const STARTS_IN = "[data-places-starts-in]";
const LOGIN_SHELL = process.env["SHELL"];

let folder = "";
let page: OpenedPage;
let pi: WorkspaceId;
let shop: WorkspaceId;

beforeEach(async () => {
	if (BROWSER_SKIP !== false) {
		return;
	}

	folder = await realpath(await mkdtemp(join(tmpdir(), "places-start-")));

	const rows = await Promise.all(
		["storefront", "orders-api", "mailer"].map(async (name) => {
			await mkdir(join(folder, name));

			return { path: `github.com/acme/${name}`, fullPath: join(folder, name) };
		}),
	);

	await writeFile(join(folder, "repos.json"), JSON.stringify(rows));
	await writeFile(join(folder, "shell"), `#!/bin/sh\ncat "${folder}/repos.json"\n`, { mode: 0o755 });
	process.env["SHELL"] = join(folder, "shell");

	page = await openPage({ plugins: [ROOT, TEST_MODEL_PROVIDER], as: owner, viewport: DESKTOP }, context);

	[pi, shop] = await page.server.host.root(async (ctx) => {
		const things = await ctx.get(Things, {});
		const root = await things.pi({}, ctx);
		const repos = [...rows.map(({ path }) => path), "github.com/acme/infra"];
		const by = { kind: "person", person: page.as.person } as const;

		return [
			root,
			(await makeWorkspace(things, Workstream, { workspace: root, name: "Shop", input: { repos }, by }, ctx))
				.workspace,
		];
	}, context);

	await testModelProvider(page.server, { workspace: pi, by: page.as, script: ["On it."] }, context);
	await page.open(targetPath([pi, shop], { kind: "workspace", workspace: shop }));
});

afterEach(async () => {
	if (BROWSER_SKIP !== false) {
		return;
	}

	await page.close(context);
	process.env["SHELL"] = LOGIN_SHELL;
	await rm(folder, { recursive: true, force: true });
});

it("starts in the first repo when the message names none", { skip: BROWSER_SKIP }, async () => {
	await startsIn("storefront");
	await say("Make it faster");
	assert.equal(await sessionFolder(), join(folder, "storefront"));
	noErrors();
});

it("starts in the repo the message names", { skip: BROWSER_SKIP }, async () => {
	await startsIn("storefront");
	await page.browser.type(FIELD, "Fix the retry bug in orders-api");
	await startsIn("orders-api");
	await page.browser.wait(shows("Named in your message"));
	await page.browser.screenshot(join(SHOTS, "places-start-named.png"));
	await send();
	assert.equal(await sessionFolder(), join(folder, "orders-api"));
	noErrors();
});

it(
	"starts in the repo the person picks, whatever the message names, until undone",
	{ skip: BROWSER_SKIP },
	async () => {
		await startsIn("storefront");
		await page.browser.type(FIELD, "Move mailer off orders-api");
		await startsIn("mailer");
		await page.browser.wait(shows("First of the 2 repos you name"));
		await pick("orders-api");
		await page.browser.wait(shows("You chose it"));

		await page.browser.evaluate(
			`[...document.querySelectorAll("button")].find((b) => b.textContent === "Undo").click()`,
		);

		await startsIn("mailer");
		await pick("storefront");
		await send();
		assert.equal(await sessionFolder(), join(folder, "storefront"));
		noErrors();
	},
);

it("doesn't offer a repo that isn't on this machine", { skip: BROWSER_SKIP }, async () => {
	await startsIn("storefront");
	await page.browser.type(FIELD, "Look at infra");
	await page.browser.click(STARTS_IN);
	await page.browser.wait(`${item("infra")}?.innerText.includes("not on this machine")`);
	assert.equal(await page.browser.evaluate(`${item("infra")}.getAttribute("aria-disabled")`), "true");
	await page.browser.screenshot(join(SHOTS, "places-start-menu.png"));
	await startsIn("storefront");
	noErrors();
});

it("fits a phone", { skip: BROWSER_SKIP }, async () => {
	await page.browser.size(PHONE);
	await startsIn("storefront");
	await page.browser.type(FIELD, "Fix the retry bug in orders-api");
	await startsIn("orders-api");
	assert.equal(await page.browser.evaluate(`document.documentElement.scrollWidth <= innerWidth`), true);
	await page.browser.screenshot(join(SHOTS, "places-start-phone.png"));
	noErrors();
});

async function startsIn(repo: string): Promise<void> {
	await page.browser.wait(`document.querySelector("${STARTS_IN} strong")?.textContent === ${JSON.stringify(repo)}`);
}

async function pick(repo: string): Promise<void> {
	await page.browser.click(STARTS_IN);
	await page.browser.wait(`${item(repo)} !== undefined`);
	await page.browser.evaluate(`${item(repo)}.click()`);
	await startsIn(repo);
}

async function say(text: string): Promise<void> {
	await page.browser.type(FIELD, text);
	await send();
}

async function send(): Promise<void> {
	await page.browser.click('button[aria-label="Send"]');
	await page.browser.wait(shows("On it."));
}

/** The folder the session on the page works in. */
async function sessionFolder(): Promise<string | undefined> {
	const session = (await page.browser.evaluate<string>("location.pathname")).split("/").at(-1) as WorkspaceId;

	return page.server.host.root(async (ctx) => {
		const things = await ctx.get(ThingsList, { workspace: session, kind: AgentKind.name, from: "" });
		const { rows } = await until(things.list, (list) => list.rows.length > 0, ctx);
		const thing = rows.map((row) => idOf(AgentKind, row)).find((id) => id !== undefined);
		assert.ok(thing);
		const agent = await ctx.get(AgentKind.contract, { workspace: session, thing });

		return (await until(agent.location, (at) => at !== null, ctx))?.folder;
	}, context);
}

const item = (repo: string): string =>
	`[...document.querySelectorAll("[role=menuitem]")].find((i) => i.innerText.startsWith(${JSON.stringify(repo)}))`;

const shows = (text: string): string => `document.body.innerText.includes(${JSON.stringify(text)})`;

function noErrors(): void {
	assert.deepEqual(page.browser.errors, []);
	assert.deepEqual(page.server.errors, []);
}
