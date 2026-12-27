// The sources, the questions and the settings on a real page, as a person meets them.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, it } from "node:test";
import { fileURLToPath } from "node:url";
import {
	type Ctx,
	BACKGROUND_CONTEXT as context,
	idOf,
	type PiRoamPrincipal,
	type SessionId,
	sessionOf,
	type ThingId,
	ThingsList,
	until,
	type WithTicks,
	type WorkspaceId,
	withTicks,
} from "@earendil-works/pi-roam/v1";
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
	TEST_MODEL_PROVIDER,
	targetPath,
	testModelProvider,
	within,
} from "@earendil-works/pi-roam/v1/testing";
import { WebKind } from "../contract.ts";
import { FIRST_SETTINGS } from "../src/providers.ts";
import { type Internet, internet } from "./internet.ts";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const BROWSER_PLUGIN = fileURLToPath(new URL("../../browser/", import.meta.url));
const WEB = "tools.pedroklein__web__web";

const hasAgentBrowser = spawnSync("agent-browser", ["--version"], { stdio: "ignore" }).status === 0;
const NEEDS_BROWSER = BROWSER_SKIP === false && !hasAgentBrowser ? "agent-browser isn't installed" : BROWSER_SKIP;

let net: Internet;
let page: OpenedPage;
let pi: WorkspaceId;
let thing: ThingId;

beforeEach(async () => {
	if (BROWSER_SKIP !== false) {
		return;
	}

	net = await internet();

	page = await openPage(
		{ plugins: [ROOT, BROWSER_PLUGIN, TEST_MODEL_PROVIDER], as: owner, viewport: DESKTOP },
		context,
	);

	pi = await page.server.host.root(async (ctx) => (await ctx.get(Things, {})).pi({}, ctx), context);

	thing = await asOwner(async (ctx) => {
		const { list } = await ctx.get(ThingsList, { workspace: pi, kind: WebKind.name, from: "" });
		const [row] = (await until(list, ({ rows }) => rows.length > 0, within("the Web", ctx))).rows;
		const found = row === undefined ? undefined : idOf(WebKind, row);
		assert.ok(found);

		return found;
	});

	await withWeb(pi, thing, async (web, ctx) => {
		await web.setKey({ provider: "brave", key: "old" }, ctx);
		await web.setReading({ reading: { offerBrowser: true, privateAddresses: true } }, ctx);
	});
});

afterEach(async () => {
	if (BROWSER_SKIP === false) {
		await page.close(context);
		await net.close();
	}
});

const asOwner = async <T>(work: (ctx: Ctx<PiRoamPrincipal>) => Promise<T>): Promise<T> =>
	(await page.server.client(page.as, context)).root(work, context);

/** Works with the Web `id` of `workspace` as the Pi's owner. */
async function withWeb(
	workspace: WorkspaceId,
	id: ThingId,
	work: (web: WithTicks<typeof WebKind.contract, ["keep"]>, ctx: Ctx<PiRoamPrincipal>) => Promise<unknown>,
): Promise<void> {
	await asOwner(async (ctx) => {
		const web = withTicks(await ctx.get(WebKind.contract, { workspace, thing: id }), "keep");
		assert.ok(web);
		await work(web, ctx);
	});
}

/** Opens a session whose agent answers each message, and each word of the plugin's, with the next of `answers`. */
async function sessionWith(answers: readonly string[]): Promise<SessionId> {
	const by = { kind: "person", person: page.as.person } as const;

	const home = await page.server.host.root(async (ctx) => {
		const input = { folder: ids.folder("/tmp") };

		return (await makeWorkspace(await ctx.get(Things, {}), Project, { workspace: pi, name: "Home", input, by }, ctx))
			.workspace;
	}, context);

	const provider = await testModelProvider(page.server, { workspace: home, by: page.as, script: answers }, context);
	const model = { provider, model: ids.model("faux-1"), thinking: "off" } as const;

	const { workspace } = await page.server.host.root(
		async (ctx) =>
			makeWorkspace(
				await ctx.get(Things, {}),
				SessionWorkspace,
				{ workspace: home, name: "Look it up", input: { model }, by },
				ctx,
			),
		context,
	);

	await page.open(targetPath([pi, home, workspace], { kind: "workspace", workspace }));

	return sessionOf(workspace);
}

const openSettings = async (): Promise<void> => page.open(targetPath([pi], { kind: "thing", workspace: pi, thing }));

const script = (code: string): string => callAnswer("codemode", { code });

const reads = async (text: string, selector = "body"): Promise<unknown> =>
	page.browser.wait(
		`[...document.querySelectorAll(${JSON.stringify(selector)})].some((e) => e.innerText.includes(${JSON.stringify(text)}))`,
	);

async function say(text: string, answer: string): Promise<void> {
	const { browser } = page;
	await browser.wait(`document.querySelector('[contenteditable="true"]')`);
	await browser.type('[contenteditable="true"]', text);
	await browser.click('button[aria-label="Send"]');
	await reads(answer);
}

async function press(label: string, inside = "body"): Promise<void> {
	const button = `[...document.querySelectorAll(${JSON.stringify(`${inside} :is(button, a)`)})].find((e) => e.checkVisibility() && !e.disabled && [e.innerText.trim(), e.ariaLabel].includes(${JSON.stringify(label)}))`;
	await page.browser.wait(button);
	await page.browser.evaluate(`${button}.click()`);
}

const clean = (): void => {
	assert.deepEqual(page.browser.errors, []);
	assert.deepEqual(page.server.errors, []);
};

it("opens the passage behind a number in an answer, and drops a page", { skip: BROWSER_SKIP }, async () => {
	net.pages.set("/limits", {
		body: "<title>Request limits</title><main><h2>Orders</h2><p>One call accepts up to 200 orders.</p></main>",
	});

	const url = `${net.url}/limits`;

	await sessionWith([
		script(
			`await ${WEB}__read({ urls: ["${url}"] }); return await ${WEB}__cite({ passages: [{ url: "${url}", quote: "accepts up to 200 orders" }] });`,
		),
		`At most 200 orders [1](${url}).`,
	]);

	await say("How many orders?", "At most 200 orders");
	await press("Show source 1");
	await reads("accepts up to 200 orders", "[data-web-sources] blockquote");
	await reads("Under “Orders”", "[data-web-sources]");
	await press("Drop: Request limits");
	await reads("Dropped by you", "[data-web-sources]");
	clean();
});

it("takes a new key in the chat and tells the agent that it can search", { skip: BROWSER_SKIP }, async () => {
	await sessionWith([
		script(`return await ${WEB}__search({ query: "orders" });`),
		"I can't search now.",
		"Good, I'll search.",
	]);

	await say("How many orders?", "I can't search now.");
	await reads("Brave refused the key, and there is no other provider to try.");
	net.answers.brave = () => Response.json({ web: { results: [] } });
	await press("Change the key", "[data-web-asks]");
	await page.browser.wait(`document.querySelector("[data-web-asks] input")`);
	await page.browser.type("[data-web-asks] input", "new");
	await page.browser.evaluate(`document.querySelector("[data-web-asks] form").requestSubmit()`);
	await reads("Good, I'll search.");
	assert.equal(net.asked.at(-1)?.headers.get("x-subscription-token"), "new");
	clean();
});

it("opens a page that needs a sign-in in the Browser, and tells the agent", { skip: NEEDS_BROWSER }, async () => {
	net.pages.set("/orders", { status: 401, body: "<title>Sign in</title>" });

	await sessionWith([
		script(`return await ${WEB}__read({ urls: ["${net.url}/orders"], purpose: "the order list" });`),
		"It needs a sign-in.",
		"I'll read it in the Browser.",
	]);

	await say("What orders are there?", "It needs a sign-in.");
	await reads("Pi wants the order list on 127.0.0.1");
	await press("Open in Browser");
	await reads("I'll read it in the Browser.");
	await page.browser.wait(`document.querySelector("[data-browser-pane] input")?.value.includes("/orders")`);
	clean();
});

it("changes the order and the settings of the providers", { skip: BROWSER_SKIP }, async () => {
	await openSettings();
	await reads("Needs a key on this Pi", '[data-web-provider="exa"]');

	await page.browser.evaluate(
		`document.querySelector('[data-web-provider="exa"] button').dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowUp", bubbles: true }))`,
	);

	await page.browser.wait(`document.querySelector("[data-web-provider]").dataset.webProvider === "exa"`);

	await page.browser.click('[data-web-provider="brave"] button[aria-expanded]');
	const country = `document.querySelector('[data-web-provider="brave"] select')`;
	await page.browser.wait(country);

	await page.browser.evaluate(
		`(() => { ${country}.value = "BR"; ${country}.dispatchEvent(new Event("change", { bubbles: true })); })()`,
	);

	net.answers.brave = () => Response.json({ web: { results: [] } });
	await page.browser.wait(`${country}.value === "BR"`);
	await press("Try a search");
	await reads("It works: 0 results");
	assert.equal(net.asked.at(-1)?.url.searchParams.get("country"), "BR");

	const label = `[...document.querySelectorAll("label")].find((e) => e.innerText.startsWith("Read private addresses"))`;
	await page.browser.evaluate(`${label}.click()`);

	await page.browser.wait(
		`${label}.parentElement.querySelector("[role=checkbox]").getAttribute("aria-checked") === "false"`,
	);

	clean();
});

it("tells which places below search with something else, and from which file", { skip: BROWSER_SKIP }, async () => {
	const folder = await mkdtemp(join(tmpdir(), "web-page-"));
	const path = join(folder, "web.json");
	const by = { kind: "person", person: page.as.person } as const;

	const work = await page.server.host.root(async (ctx) => {
		const things = await ctx.get(Things, {});
		const project = { workspace: pi, name: "Work", input: { folder: ids.folder("/tmp") }, by };
		const { workspace } = await makeWorkspace(things, Project, project, ctx);

		const settings = {
			providers: [FIRST_SETTINGS.searxng],
			reading: { offerBrowser: true, privateAddresses: false },
		};

		const made = await makeThing(things, WebKind, { workspace, name: "Web", input: { settings }, by }, ctx);

		return { workspace, web: made.thing };
	}, context);

	await withWeb(work.workspace, work.web, async (web, ctx) => web.keepIn({ path }, ctx));
	await openSettings();
	await reads("Different below Global", "[data-web-below]");
	await reads("Work SearXNG only", "[data-web-below]");
	await reads(path, "[data-web-below]");
	assert.equal(await page.browser.evaluate(`document.querySelectorAll("[data-web-below] li").length`), 1);
	await rm(folder, { recursive: true });
	clean();
});
