// Guide as people meet it on the page: adding a plugin, playing the demo to its end, and what somebody else may do.
import assert from "node:assert/strict";
import { mkdtemp, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, afterEach, it } from "node:test";
import { BACKGROUND_CONTEXT as context, editor, type KindName } from "@earendil-works/pi-roam/v1";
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

const GATEWAY = "pedroklein.gateway.gateway" as KindName;

const COMMAND_KEY = process.platform === "darwin" ? "metaKey" : "ctrlKey";

const TOUR = ["ask", "plan", "artifacts", "mockups", "guard", "annotate", "adhd", "tree"];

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

it("adds what a plugin stands on with it", { skip: BROWSER_SKIP }, async () => {
	const { page: at, wait, press } = await opened([]);
	await at.open(GUIDE);
	await press('[data-add="presentations"]');
	await press('button[data-add="presentations"]');
	await wait('[data-plugin="presentations"][data-standing="on"]');
	await wait('[data-plugin="artifacts"][data-standing="on"]');
	assert.deepEqual(at.server.errors, []);
});

const stop = (id: string): string => `[data-guide-stop="${id}"]`;
const rings = (say: string): string => `[data-guide-ring="${say}"]`;

it("marks what each stop is about, on the plugins' own controls", { skip: BROWSER_SKIP }, async () => {
	const { page: at, wait, press } = await opened(TOUR);
	await at.open(GUIDE);
	await press("[data-play-demo]");
	await wait(rings("explainThis"));
	await press('[data-ask-option="Redis"] [data-ask-explain]');
	await wait(rings("askOn"));
	await at.browser.evaluate(`document.querySelector("[data-transcript-scroller]").scrollTo(0, 1e6)`);
	await press("[data-guide-next]");
	await wait(rings("openDetails"));
	await press('[data-ask-details="Redis"]');
	await wait(rings("compareBoth"));
	await press('[data-ask-show="all"]');
	await wait(rings("pickThere"));
	await press("[data-guide-next]");
	await wait(rings("pickOne"));
	await press('[data-ask-option="Postgres"] [role="radio"]');
	await wait(rings("addNote"));
	await press("[data-guide-next]");
	await wait(rings("handBack"));
	await press("[data-ask-send]");
	await wait(rings("openPlan"));
	await press("[data-plan-line] button");
	await wait(rings("openStep"));
	await press('[data-plan-step="old"] [aria-expanded="false"]');
	await wait(rings("leaveNote"));
	await press("[data-guide-next]");
	await wait("[data-guard-deny]");
	await wait(rings("openMockup"));
	assert.equal(await at.browser.evaluate(`document.querySelector("[data-large]")`), null);
	await press("[data-mockup-card] button");
	await wait(rings("pickPage"));
	await press('[data-mockup-pick="link"]');
	await wait(rings("pressPart"));
	await at.browser.escape();
	await wait(rings("openMockup"));
	await press("[data-guide-next]");
	await wait(rings("forAWhile"));
	await press("[data-guide-next]");
	await press("[data-guard-deny]");
	await wait(rings("sayInstead"));
	await press("[data-guard-confirm]");
	await wait(rings("selectWords"));
	assert.deepEqual(at.server.errors, []);
});

it("goes on for whoever presses Next, and deletes the session at the end", { skip: BROWSER_SKIP }, async () => {
	const { page: at, browser, wait, press } = await opened(TOUR);
	const folders = async () => (await readdir(temporary)).filter((name) => name.startsWith("guide-demo-"));
	const before = await folders();
	await at.open(`/-/mockups?app=${GuideApp}`);
	await press("[data-play-demo]");
	await wait(rings("explainThis"));
	assert.equal((await folders()).length, before.length + 1);
	await press('[data-guide-jump="annotate"]');
	await wait(rings("selectWords"));
	await browser.wait(`document.body.innerText.includes("The old login stays, because you said no")`);
	await press("[data-guide-next]");
	await wait(rings("wholeBlocks"));
	await press("[data-guide-next]");
	await wait(rings("selectWords"));
	await press("[data-guide-next]");
	await wait(rings("keepLater"));
	await press("[data-guide-next]");
	await wait(stop("desk"));
	await press("[data-guide-next]");
	await wait(stop("focus"));
	await press("[data-guide-next]");
	await wait(rings("openTree"));
	await press("[data-tree-open]");
	await wait(rings("pressMessage"));
	await press("[data-guide-back]");
	await wait(stop("focus"));
	await press("[data-guide-next]");
	await press("[data-tree-row]");
	await wait(rings("sendAgain"));
	await browser.escape();
	await press("[data-guide-next]");
	await wait('[data-guide="more"]');

	const ends = Date.now() + 15_000;

	while (Date.now() < ends && (await folders()).length > before.length) {
		await new Promise((resolve) => {
			setTimeout(resolve, 200);
		});
	}

	assert.deepEqual(await folders(), before);
	assert.deepEqual(at.server.errors, []);
});

it("opens its place and its sessions in Guide, wherever the person comes from", { skip: BROWSER_SKIP }, async () => {
	const { page: at, browser, wait, press } = await opened(["plan"]);
	await at.open(GUIDE);
	await press("[data-play-demo]");
	await wait('[data-guide="session"] [data-guide-session][aria-current="page"]');
	await wait(rings("openPlan"));
	await at.open("/?app=pi.coding.app");
	const place = `[...document.querySelectorAll("[data-coding-sidebar] a")].find((each) => each.innerText.trim() === "Guide")`;
	await browser.wait(place);
	await browser.evaluate(`${place}.click()`);
	await wait('[data-guide="first"]');
	await press("[data-guide-session]");
	await wait('[data-guide="session"]');
	await wait(rings("openPlan"));
	assert.deepEqual(at.server.errors, []);
});

it("leaves Guide for what isn't in it", { skip: BROWSER_SKIP }, async () => {
	const { page: at, browser, wait, press } = await opened(["sandboxes", "gateway"]);
	await at.open(`/-/sandboxes?app=${GuideApp}`);
	await press('[data-step="image"] button');
	await wait('[data-things-settings="thing"]');

	await at.server.host.root(async (ctx) => {
		const things = await ctx.get(Things, {});
		const by = { kind: "system", as: "owner" } as const;
		await things.make({ kind: GATEWAY, workspace: await things.pi({}, ctx), name: "Models", input: {}, by }, ctx);
	}, context);

	await at.open(`/-/gateway?app=${GuideApp}`);
	await wait("[data-setup-gateway]");
	await browser.evaluate(`document.querySelector("[data-setup-gateway] ~ button").click()`);
	await wait("[data-gateway-page]");
});

it("says what a plugin still needs, also when nothing is missing", { skip: BROWSER_SKIP }, async () => {
	const { page: at, browser, wait, press } = await opened(["themes", "gateway"]);
	const home = await mkdtemp(join(temporary, "home-"));
	const before = { HOME: process.env["HOME"], SHELL: process.env["SHELL"] ?? "/bin/sh", PATH: process.env["PATH"] };
	Object.assign(process.env, { HOME: home, SHELL: "/bin/sh", PATH: "/usr/bin:/bin:/usr/sbin:/sbin" });

	try {
		await at.open(GUIDE);
		await wait('[data-setups] [data-row="themes"][data-standing="needsProgram"]');
		await wait('[data-setups] [data-row="gateway"][data-standing="notSetUp"]');
		await browser.click('[data-setups] [data-row="themes"] a');
		await wait('[data-setup="open"] [data-step="themesCli"][data-now="true"]');
		await writeFile(join(home, ".profile"), "themes() { :; }\n");
		await press("[data-check-again]");
		await wait('[data-setup="ready"] [data-step="themesCli"][data-done="true"]');
		await at.open(GUIDE);
		await wait('[data-setups] [data-row="themes"][data-standing="on"]');
	} finally {
		Object.assign(process.env, before);
	}
});

it("tells somebody who isn't an owner to ask one, and lets them play", { skip: BROWSER_SKIP }, async () => {
	const { page: at, browser, wait, press } = await opened(["plan"], member);
	await at.open(GUIDE);
	await wait('[data-row="tree"]');
	await browser.wait(`document.querySelector('[data-row="tree"]').innerText.includes("Ask an owner to add it")`);
	assert.equal(await browser.evaluate(`document.querySelectorAll("[data-add]").length`), 0);
	await press("[data-play-demo]");
	await wait(rings("openPlan"));
	await press("[data-guide-next]");
	await wait('[data-guide="more"]');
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
		`document.dispatchEvent(new KeyboardEvent("keydown", { key: "k", code: "KeyK", ${COMMAND_KEY}: true, bubbles: true }))`,
	);

	await wait('[role="dialog"] input');
	await browser.type('[role="dialog"] input', "open guide");
	await browser.wait(`document.querySelector('[role="option"]')?.innerText.includes("Open Guide")`);
	await browser.enter();
	await wait('[data-guide="first"]');
});
