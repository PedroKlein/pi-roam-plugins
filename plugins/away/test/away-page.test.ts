// The button and the settings on a real page, and the page going where an alert leads.
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, it } from "node:test";
import { setTimeout as sleep } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import {
	BACKGROUND_CONTEXT as context,
	type FolderPath,
	Question,
	type SessionId,
	sessionOf,
	uuidv7,
} from "@earendil-works/pi-roam/v1";
import { Project } from "@earendil-works/pi-roam/v1/coding";
import { MyPreferences } from "@earendil-works/pi-roam/v1/preferences";
import { makeWorkspace, raiseAsServer, Things } from "@earendil-works/pi-roam/v1/server";
import { SessionControl, SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import {
	BROWSER_SKIP,
	callAnswer,
	DESKTOP,
	ids,
	type OpenedPage,
	openPage,
	owner,
	PHONE,
	person,
	SHOTS,
	TEST_MODEL_PROVIDER,
	targetPath,
	testModelProvider,
} from "@earendil-works/pi-roam/v1/testing";
import { RunAlerts } from "../contract.ts";
import { type FakeMac, fakeMac } from "./fake-mac.ts";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const BUTTON = "[data-away]";

/** The test model repeats its last answer: a session that never ends its run. */
const STEP = callAnswer("codemode", { code: "return 1;" });

/** What the Mac app's web view gives a page: the channel by which Pi's page knows it is in the app. */
const APP = "window.webkit = { messageHandlers: { piHost: { postMessage: () => {} } } }";

let mac: FakeMac;
let folder: FolderPath;
let page: OpenedPage | undefined;

beforeEach(async () => {
	mac = await fakeMac();
	folder = ids.folder(await mkdtemp(join(tmpdir(), "away-page-")));
});

afterEach(async () => {
	await page?.close(context);
	page = undefined;
	await mac.close();
	await rm(folder, { recursive: true, force: true });
});

it("shows that the Mac stays awake, and changes it", { skip: BROWSER_SKIP }, async () => {
	const { browser, server } = await openedAtSession();
	await browser.wait(`document.querySelector(${JSON.stringify(BUTTON)})?.ariaLabel.includes("staying awake")`);
	await browser.click(BUTTON);
	await browser.wait(`document.body.innerText.includes("1 agent working")`);
	await pressed("While working", "On", "Off");
	await drawn();
	await browser.screenshot(join(SHOTS, "away-popover.png"));

	await choose("Until I stop it");
	await pressed("Until I stop it", "On", "Off");
	await choose("Until I stop it");
	await pressed("While working", "On", "Off");

	await browser.evaluate(
		`[...document.querySelectorAll("[role=group]")].find((e) => e.textContent === "OnOff").lastElementChild.click()`,
	);

	await choose("Until tomorrow");
	await pressed("While working", "Off", "Until tomorrow");
	await drawn();
	await browser.screenshot(join(SHOTS, "away-popover-paused.png"));
	assert.deepEqual(browser.errors, []);
	assert.deepEqual(server.errors, []);
});

it("leads to its settings", { skip: BROWSER_SKIP }, async () => {
	const { browser, server } = await openedAtSession();
	await browser.wait(`document.querySelector(${JSON.stringify(BUTTON)})`);
	await browser.click(BUTTON);

	await browser.evaluate(
		`new Promise(requestAnimationFrame).then(() => [...document.querySelectorAll("a")].find((e) => e.textContent === "Alert settings").click())`,
	);

	await browser.wait(`document.body.innerText.includes("Down to 20%")`);

	await browser.wait(`!document.body.innerText.includes("Pause all alerts")`);
	await drawn();
	await browser.screenshot(join(SHOTS, "away-settings.png"));
	assert.deepEqual(browser.errors, []);
	assert.deepEqual(server.errors, []);
});

it("says when macOS blocks alerts, on a phone too", { skip: BROWSER_SKIP }, async () => {
	await mac.says({ kind: "denied" });
	const { browser } = await openedAtSession();
	await browser.size(PHONE);
	await browser.wait(`document.querySelector(${JSON.stringify(BUTTON)})?.offsetWidth > 0`);
	await browser.click(BUTTON);
	await browser.wait(`document.body.innerText.includes("macOS blocks these alerts")`);
	await drawn();
	await browser.screenshot(join(SHOTS, "away-phone.png"));
	assert.deepEqual(browser.errors, []);
});

it("alerts for the session on screen behind another app", { skip: BROWSER_SKIP }, async () => {
	const opened = await openedAtSession({ before: "document.hasFocus = () => false", script: ["First.", "All done."] });
	const { browser, server, session } = opened;
	await browser.wait(`document.body.innerText.includes("First.")`);

	await (await server.client(opened.as, context)).root(async (ctx) => {
		const mine = await ctx.get(MyPreferences, { key: RunAlerts.name });
		await mine.set({ version: RunAlerts.version, value: "all" }, ctx);
	}, context);

	await send(opened, session);
	await browser.wait(`document.body.innerText.includes("All done.")`);
	await until(async () => (await mac.shown()).at(-1)?.body === "All done.");
	assert.deepEqual(await mac.removed(), []);
	await browser.evaluate(`document.hasFocus = () => true, window.dispatchEvent(new Event("focus")), null`);
	await until(async () => (await mac.removed()).length === 1);
	assert.deepEqual(browser.errors, []);
});

it("goes where an alert leads, in the Mac app", { skip: BROWSER_SKIP }, async () => {
	const { browser, server } = await openedAtSession({ before: APP });
	await browser.wait(`document.querySelector(${JSON.stringify(BUTTON)})`);

	await server.host.root(async (ctx) => {
		const things = await ctx.get(Things, {});
		const workspace = await things.pi({}, ctx);
		const by = { kind: "person", person: await things.owner({}, ctx) } as const;
		const input = { question: "Which store?", choices: ["Postgres", "Redis"] };
		await raiseAsServer(things, Question, { workspace, input, why: "", by, key: "store" }, ctx);
	}, context);

	await until(async () => (await mac.shown()).length === 1);
	await mac.says({ kind: "opened", id: (await mac.shown())[0]?.id });
	await browser.wait(`location.pathname.includes("~inbox/") && document.body.innerText.includes("Which store?")`);
	assert.deepEqual(browser.errors, []);
});

it("has no button and no settings for anyone but the owner", { skip: BROWSER_SKIP }, async () => {
	page = await openPage(
		{ plugins: [ROOT], as: async (server) => person(server, { name: "Ada" }, context), viewport: DESKTOP },
		context,
	);

	await page.open("/");
	await page.browser.wait(`document.querySelector("[data-account]")`);

	assert.equal(
		await page.browser.evaluate<boolean>(`document.querySelector(${JSON.stringify(BUTTON)}) === null`),
		true,
	);

	await page.open("/?modal=pi.chrome.me/preferences");
	await page.browser.wait(`document.body.innerText.includes("Theme")`);
	assert.equal(await page.browser.evaluate<boolean>(`document.body.innerText.includes("Keep awake")`), false);
	assert.deepEqual(page.browser.errors, []);
});

/** The owner's page on a session whose agent works, in a place with one more session. */
async function openedAtSession({
	before,
	script = [STEP],
}: {
	readonly before?: string;
	readonly script?: readonly string[];
} = {}): Promise<OpenedPage & { readonly session: SessionId }> {
	page = await openPage({ plugins: [ROOT, TEST_MODEL_PROVIDER], as: owner, viewport: DESKTOP }, context);
	const opened = page;
	const by = { kind: "person", person: opened.as.person } as const;

	const { pi, home } = await opened.server.host.root(async (ctx) => {
		const things = await ctx.get(Things, {});
		const root = await things.pi({}, ctx);

		const made = await makeWorkspace(
			things,
			Project,
			{ workspace: root, name: "My setup", input: { folder }, by },
			ctx,
		);

		return { pi: root, home: made.workspace };
	}, context);

	const provider = await testModelProvider(opened.server, { workspace: home, by: opened.as, script }, context);

	const session = await opened.server.host.root(async (ctx) => {
		const things = await ctx.get(Things, {});
		const input = { model: { provider, model: ids.model("faux-1"), thinking: "off" } } as const;
		await makeWorkspace(things, SessionWorkspace, { workspace: home, name: "Update the skill", input, by }, ctx);

		const made = await makeWorkspace(
			things,
			SessionWorkspace,
			{ workspace: home, name: "Move sessions to Postgres", input, by },
			ctx,
		);

		const id = sessionOf(made.workspace);

		return id;
	}, context);

	if (before !== undefined) {
		await opened.browser.call("Page.addScriptToEvaluateOnNewDocument", { source: before });
	}

	await send(opened, session);
	await opened.open(targetPath([pi, home, session], { kind: "workspace", workspace: session }));

	return { ...opened, session };
}

async function send({ server, as }: OpenedPage, session: SessionId): Promise<void> {
	await server.host.root(async (ctx) => {
		await (await ctx.get(SessionControl, { session })).send(
			{
				text: "Move the login sessions out of memory.",
				author: { kind: "person", person: as.person, name: as.name },
				requestId: uuidv7(),
			},
			ctx,
		);
	}, context);
}

async function until(done: () => Promise<boolean>): Promise<void> {
	while (!(await done())) {
		await sleep(50);
	}
}

/** Presses the popover's choice named `label`. */
async function choose(label: string): Promise<void> {
	await page?.browser.evaluate(
		`[...document.querySelectorAll("[role=group] button")].find((e) => e.textContent === ${JSON.stringify(label)}).click()`,
	);
}

/** Waits until the popover's three choices stand so. */
async function pressed(...labels: readonly string[]): Promise<void> {
	await page?.browser.wait(
		`[...document.querySelectorAll('[role=group] [aria-pressed="true"]')].map((e) => e.textContent).join() === ${JSON.stringify(labels.join())}`,
	);
}

/** Waits until nothing fades or slides any more. */
async function drawn(): Promise<void> {
	await page?.browser.evaluate(
		`Promise.allSettled(document.getAnimations().filter((a) => a.effect.getTiming().iterations !== Infinity).map((a) => a.finished)).then(() => null)`,
	);
}
