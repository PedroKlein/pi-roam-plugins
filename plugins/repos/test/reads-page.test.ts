// What a person sees of it: the agent's calls in the conversation, and the page of what the repos read.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { afterEach, beforeEach, it } from "node:test";
import { fileURLToPath } from "node:url";
import { BACKGROUND_CONTEXT as context, sessionOf, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import { Project } from "@earendil-works/pi-roam/v1/coding";
import { makeThing, makeWorkspace, Things } from "@earendil-works/pi-roam/v1/server";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import {
	BROWSER_SKIP,
	callAnswer,
	DESKTOP,
	ids,
	type OpenedPage,
	openPage,
	owner,
	PHONE,
	SHOTS,
	TEST_MODEL_PROVIDER,
	targetPath,
	testModelProvider,
} from "@earendil-works/pi-roam/v1/testing";
import { type ReadsId, ReadsKind } from "../contract.ts";
import { LIB, type Shop, shopMachine } from "./shop.ts";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const NOTE = "A cart holds 50 lines at most.";
const ANSWER = "50 lines, set in the cart library.";

let machine: Shop;
let page: OpenedPage | undefined;
let pi: WorkspaceId;
let home: WorkspaceId;
let thing: ReadsId;

beforeEach(async () => {
	if (BROWSER_SKIP !== false) {
		return;
	}

	machine = await shopMachine();
	const made = await openPage({ plugins: [ROOT, TEST_MODEL_PROVIDER], as: owner, viewport: DESKTOP }, context);
	page = made;
	const by = { kind: "person", person: made.as.person } as const;

	[pi, home, thing] = await made.server.host.root(async (ctx) => {
		const things = await ctx.get(Things, {});
		const root = await things.pi({}, ctx);
		const input = { folder: ids.folder(machine.shop) };
		const { workspace } = await makeWorkspace(things, Project, { workspace: root, name: "Shop", input, by }, ctx);
		const reads = await makeThing(things, ReadsKind, { workspace, name: "Repos", input: {}, by }, ctx);

		return [root, workspace, reads.thing];
	}, context);

	const code = [
		call("add", { repo: LIB, version: "1.2.0", reason: "The cart. Read it before you change checkout." }),
		call("search", { repo: LIB, text: "LIMIT" }),
		call("note", { repo: LIB, text: NOTE }),
	].join("\n");

	const script = [callAnswer("codemode", { code }), ANSWER];
	const provider = await testModelProvider(made.server, { workspace: home, by: made.as, script }, context);
	const model = { provider, model: ids.model("faux-1"), thinking: "off" } as const;

	const session = await made.server.host.root(async (ctx) => {
		const at = { workspace: home, name: "Cart limit", input: { model }, by };

		return sessionOf((await makeWorkspace(await ctx.get(Things, {}), SessionWorkspace, at, ctx)).workspace);
	}, context);

	await made.open(targetPath([pi, home, session], { kind: "workspace", workspace: session }));
	await made.browser.type('[contenteditable="true"]', "How many lines can a cart hold?");
	await made.browser.click('button[aria-label="Send"]');
	await made.browser.wait(shows(ANSWER));
});

afterEach(async () => {
	if (page !== undefined) {
		await page.close(context);
		page = undefined;
		await machine.close();
	}
});

it("keeps what the agent added, searched and noted in the conversation", { skip: BROWSER_SKIP }, async () => {
	const { browser } = opened();
	await browser.wait(shows("Added acme/lib, version v1.2.0, to what acme/shop reads"));
	await browser.wait(shows("Searched acme/lib for “LIMIT”"));
	await browser.wait(shows("Saved a note on acme/lib"));
	await browser.wait(shows(NOTE));
	await browser.screenshot(join(SHOTS, "repos-session.png"));
	noErrors();
});

it(
	"shows what each repo reads, updates it when the repo moves on, and removes it",
	{ skip: BROWSER_SKIP },
	async () => {
		const { browser } = opened();
		await openReads();
		await browser.wait(shows(NOTE));
		await browser.screenshot(join(SHOTS, "repos-page.png"));
		assert.equal(await browser.evaluate(shows("now uses")), false);

		await machine.dependsOn("1.3.0");
		await opened().open(targetPath([pi, home], { kind: "workspace", workspace: home }));
		await openReads();
		await browser.wait(shows("shop now uses 1.3.0."));
		await browser.screenshot(join(SHOTS, "repos-warning.png"));
		await press(`e.textContent === "Read 1.3.0 instead"`);
		await browser.wait(`!${shows("now uses")}`);
		await browser.wait(shows("at v1.2.0"));

		await press(`e.getAttribute("aria-label") === "Remove this note"`);
		await browser.wait(`!${shows(NOTE)}`);
		await press(`e.getAttribute("aria-label") === "Stop reading acme/lib"`);
		await browser.wait(shows("Nothing yet."));
		noErrors();
	},
);

it(
	"moves a repo's list into the repo and back, and shows what an agent then changes",
	{ skip: BROWSER_SKIP },
	async () => {
		const { browser } = opened();
		const file = join(machine.shop, ".roam", "repos.json");
		await openReads();
		await press(`e.textContent === "Keep in this repo"`);
		await browser.wait(shows("What the file will hold"));
		await browser.wait(`document.querySelector("form pre")?.textContent.includes(${JSON.stringify(NOTE)})`);
		assert.equal(await browser.evaluate(shows("is a public repo")), false);
		await browser.size(PHONE);
		await browser.screenshot(join(SHOTS, "repos-keep-phone.png"));
		assert.equal(await browser.evaluate("document.documentElement.scrollWidth > innerWidth"), false);
		await browser.size(DESKTOP);
		await press(`e.textContent === "Move to the repo"`);
		await browser.wait(shows("Kept in .roam/repos.json, not committed yet"));
		await browser.wait(shows(NOTE));

		await press(`e.getAttribute("aria-label") === "Remove this note"`);
		await browser.wait(`!${shows(NOTE)}`);
		assert.doesNotMatch(await readFile(file, "utf8"), /notes/);

		await press(`e.textContent === "Keep in Roam instead"`);
		await press(`e.textContent === "Move to Roam"`);
		await browser.wait(shows("Keep in this repo"));
		await browser.wait(shows("acme/lib"));
		await assert.rejects(readFile(file));
		noErrors();
	},
);

it("adds a repo by hand, and fits a phone", { skip: BROWSER_SKIP }, async () => {
	const { browser } = opened();
	await openReads();
	await press(`e.getAttribute("aria-label")?.startsWith("Stop reading") === true`);
	await browser.wait(shows("Nothing yet."));
	await browser.size(PHONE);
	await press(`e.textContent === "Add"`);
	await browser.wait(`document.querySelectorAll("form input").length === 4`);

	for (const [index, text] of ["github.com/acme/shop", LIB, "9.9.9", "The cart."].entries()) {
		await field(index, text);
	}

	await browser.click('form button[type="submit"]');
	await browser.wait(shows("has no such version"));
	await field(2, "1.2.0");
	await browser.click('form button[type="submit"]');
	await browser.wait(`!document.querySelector("form input") && ${shows("The cart.")}`);
	await browser.screenshot(join(SHOTS, "repos-phone.png"));
	assert.equal(await browser.evaluate("document.documentElement.scrollWidth > innerWidth"), false);
	assert.ok((await browser.evaluate<number>(`document.querySelector("[data-read]").offsetWidth`)) > 300);
	noErrors();
});

function opened(): OpenedPage {
	assert.ok(page);

	return page;
}

async function openReads(): Promise<void> {
	await opened().open(targetPath([pi, home], { kind: "thing", workspace: home, thing }));
	await opened().browser.wait(shows("What your repos read"));
}

async function field(index: number, text: string): Promise<void> {
	const { browser } = opened();

	await browser.evaluate(
		`(() => { const i = document.querySelectorAll("form input")[${String(index)}]; i.focus(); i.select(); })()`,
	);

	await browser.call("Input.insertText", { text });
}

async function press(which: string): Promise<void> {
	const { browser } = opened();
	await browser.wait(`[...document.querySelectorAll("button")].some((e) => ${which})`);
	await browser.evaluate(`[...document.querySelectorAll("button")].find((e) => ${which}).click()`);
}

function noErrors(): void {
	assert.deepEqual(opened().browser.errors, []);
	assert.deepEqual(opened().server.errors, []);
}

function call(tool: string, args: object): string {
	return `await tools.pedroklein__repos__reads__${tool}(${JSON.stringify(args)});`;
}

function shows(text: string): string {
	return `document.body.innerText.includes(${JSON.stringify(text)})`;
}
