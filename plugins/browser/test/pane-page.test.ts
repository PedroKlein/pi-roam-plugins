// The Browser pane on a real page: a session's agent (the test model) opens pages and tabs with the browser tools,
// and the pane of the person watching the session opens by itself, live, with the agent's active tab.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, it } from "node:test";
import { fileURLToPath } from "node:url";
import { BACKGROUND_CONTEXT as context, type FolderPath, type SessionId, sessionOf } from "@earendil-works/pi-roam/v1";
import { Project } from "@earendil-works/pi-roam/v1/coding";
import { makeWorkspace, Things } from "@earendil-works/pi-roam/v1/server";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import {
	BROWSER_SKIP,
	callAnswer,
	DESKTOP,
	ids,
	type OpenedPage,
	openPage,
	owner,
	SHOTS,
	TEST_MODEL_PROVIDER,
	targetPath,
	testModelProvider,
} from "@earendil-works/pi-roam/v1/testing";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const FIRST = "data:text/html,<title>First</title><h1>First page</h1>";
const SECOND = "data:text/html,<title>Second</title><h1>Second tab</h1>";

const SCRIPT = `
	const b = tools.pedroklein__browser__tools;
	await b.open({ url: ${JSON.stringify(FIRST)} });
	const { tabs } = await b.tab({ action: "new", url: ${JSON.stringify(SECOND)} });
	return tabs;
`;

const SKIP = BROWSER_SKIP === false && !installed() ? "agent-browser isn't installed" : BROWSER_SKIP;

let page: OpenedPage | undefined;
let folder: FolderPath | undefined;
let session: SessionId | undefined;

beforeEach(async () => {
	if (SKIP !== false) {
		return;
	}

	const work = ids.folder(await mkdtemp(join(tmpdir(), "browser-page-")));
	folder = work;
	const opened = await openPage({ plugins: [ROOT, TEST_MODEL_PROVIDER], as: owner, viewport: DESKTOP }, context);
	page = opened;
	const by = { kind: "person", person: opened.as.person } as const;

	const { pi, home } = await opened.server.host.root(async (ctx) => {
		const things = await ctx.get(Things, {});
		const root = await things.pi({}, ctx);

		const made = await makeWorkspace(
			things,
			Project,
			{ workspace: root, name: "Home", input: { folder: work }, by },
			ctx,
		);

		return { pi: root, home: made.workspace };
	}, context);

	const provider = await testModelProvider(
		opened.server,
		{ workspace: home, by: opened.as, script: [callAnswer("codemode", { code: SCRIPT }), "Both are open."] },
		context,
	);

	const model = { provider, model: ids.model("faux-1"), thinking: "off" } as const;

	const made = await opened.server.host.root(async (ctx) => {
		const things = await ctx.get(Things, {});

		return makeWorkspace(things, SessionWorkspace, { workspace: home, name: "Browse", input: { model }, by }, ctx);
	}, context);

	session = sessionOf(made.workspace);
	await opened.open(targetPath([pi, home, made.workspace], { kind: "workspace", workspace: made.workspace }));
});

afterEach(async () => {
	if (session !== undefined) {
		execFileSync("agent-browser", ["--session", `pi-${session}`, "close"], { stdio: "ignore" });
	}

	await page?.close(context);

	if (folder !== undefined) {
		await rm(folder, { recursive: true, force: true });
	}
});

it("opens the Browser pane by itself when the agent browses, showing its active tab live", { skip: SKIP }, async () => {
	assert.ok(page);
	const { browser } = page;
	await browser.wait(`document.querySelector('[contenteditable="true"]')`);
	await browser.type('[contenteditable="true"]', "Open both pages.");
	await browser.click('button[aria-label="Send"]');

	await browser.wait(
		`document.querySelector('[data-transcript-answer="final"]')?.textContent.includes("Both are open")`,
	);

	await browser.wait(`document.querySelector("[data-browser-pane] img")?.naturalWidth > 0`);
	await browser.wait(`document.querySelector("[data-browser-pane]")?.innerText.includes("Second")`);

	// The browser's window takes the pane's shape (at least 640 wide), so the page fills the pane.
	await browser.wait(`(() => {
		const view = document.querySelector("[data-browser-pane] [role=application]").getBoundingClientRect();
		const frame = document.querySelector("[data-browser-pane] img");
		return frame.naturalWidth >= 640 && Math.abs(frame.naturalWidth / frame.naturalHeight - view.width / view.height) < 0.05;
	})()`);

	await browser.screenshot(join(SHOTS, "browser-pane.png"));

	assert.equal(
		await browser.evaluate<boolean>(
			`[...document.querySelectorAll("[data-browser-pane] button")].some((b) => b.textContent === "Take control")`,
		),
		true,
	);

	assert.deepEqual(browser.errors, []);
	assert.deepEqual(page.server.errors, []);
});

function installed(): boolean {
	try {
		execFileSync("agent-browser", ["--version"], { stdio: "ignore" });

		return true;
	} catch {
		return false;
	}
}
