// A review as a person meets it: the card, the line under the message box, the pane, the repo's page, and the commands.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, it } from "node:test";
import { fileURLToPath } from "node:url";
import { BACKGROUND_CONTEXT as context, sessionOf } from "@earendil-works/pi-roam/v1";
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
	TEST_MODEL_PROVIDER,
	targetPath,
	testModelProvider,
} from "@earendil-works/pi-roam/v1/testing";
import { type GitHub, gitHub, type PullMade } from "./git-hub.ts";

const ROOT = fileURLToPath(new URL("../", import.meta.url));

const FOUND = [
	{
		id: "twice",
		title: "Pay twice charges twice",
		who: "Anyone on a slow phone",
		breaks: "Two charges",
		fixes: [
			{ title: "Turn the button off", lines: 15 },
			{ title: "Refuse it on the server", lines: 70 },
		],
	},
	{ id: "clock", title: "The clocks change", breaks: "An hour late", leave: "Two nights a year", fixes: [fix(60)] },
	{
		id: "key",
		title: "Viewers can read the key",
		breaks: "The key leaks",
		risk: "security",
		leave: "You have no viewers",
		fixes: [fix(3)],
	},
];

const INBOX = '[data-coding-rail-foot] [aria-label="Inbox"], [data-coding-sidebar] [aria-label^="Inbox"]';

const BOX = '[contenteditable="true"]';

const REVIEW = script(call("start", { title: "Last commit" }), call("report", { findings: FOUND }));

let page: OpenedPage | undefined;
let folder: string;
let gh: GitHub | undefined;

beforeEach(async () => {
	folder = mkdtempSync(join(tmpdir(), "shop-"));

	if (BROWSER_SKIP === false) {
		page = await openPage({ plugins: [ROOT, TEST_MODEL_PROVIDER], as: owner, viewport: DESKTOP }, context);
	}
});

afterEach(async () => {
	await page?.close(context);
	rmSync(folder, { recursive: true });
	gh?.close();
	gh = undefined;
});

it("goes from the card to the fixes, a second look and the end", { skip: BROWSER_SKIP }, async () => {
	const again = { id: "off", title: "The button stays off", breaks: "Until a reload", from: "twice", leave: "Rare" };

	const { browser, server } = await sessionSaying([
		REVIEW,
		"Three findings.",
		script(call("fixed", { id: "twice", added: 93, removed: 3 })),
		"It is fixed.",
		"I could not make it smaller.",
		script(call("report", { findings: [{ ...again, fixes: [fix(18)] }], again: true })),
		"I would stop.",
	]);

	await say(browser, "Review it", "Three findings.");
	await reads(browser, "[data-findings-card]", "3 findings, 2 worth fixing");
	assert.equal(await browser.evaluate(`document.querySelector("[data-findings-card-go]") === null`), true);
	await reads(browser, "[data-findings-line]", "3 findings, 2 to fix");
	await press(browser, "[data-findings-line]");
	await reads(browser, '[data-findings-row="twice"]', "Only read in the code, a guess");
	await reads(browser, "[data-findings-go]", "Choose for 1 first");
	await reads(browser, '[data-findings-row="key"]', "Security");
	await reads(browser, '[data-findings-row="key"]', "The agent would leave it: You have no viewers");
	await press(browser, '[data-findings-row="key"] [data-findings-pick="leave"]');
	await reads(browser, "[data-findings-go]", "Fix 1");
	await reads(browser, "[data-findings]", "Fixing all 3 would add 78");

	await press(browser, '[data-findings-row="twice"] button');
	await reads(browser, "[data-findings-one]", "Not seen happening");
	await press(browser, '[data-findings-option="1"]');
	await press(browser, "[data-findings-back]");
	await press(browser, '[data-findings-row="twice"] [data-findings-pick="fix"]');
	await press(browser, '[data-findings-row="key"] [data-findings-pick="fix"]');
	await reads(browser, "[data-findings]", "About 73 lines");
	await press(browser, '[data-findings-row="key"] [data-findings-pick="leave"]');
	await press(browser, '[data-findings-row="twice"] button');
	await press(browser, '[data-findings-option="0"]');
	await press(browser, "[data-findings-next]");
	await press(browser, '[data-findings-option="leave"]');
	await type(browser, "[data-findings-why]", "I sell nothing at night");
	await browser.click("[data-findings-back]");
	await press(browser, '[data-findings-row="clock"] [data-findings-pick="leave"]');

	await press(browser, "[data-findings-go]");
	await reads(browser, "body", "- Pay twice charges twice. Turn the button off.");
	await reads(browser, "[data-findings-moment=fixed]", "Fixed: Pay twice charges twice\n+90 lines");
	await reads(browser, "[data-findings-line]", "1 fixed\n+90 lines");
	await press(browser, "[data-findings-smaller]");
	await reads(browser, "body", "I could not make it smaller.");
	await press(browser, "[data-findings-again]");
	await reads(browser, "[data-findings-stop]", "The one new finding comes from a fix");
	await reads(browser, '[data-findings-row="off"]', "From the fix for: Pay twice charges twice");
	await press(browser, "[data-findings-finish]");
	await browser.wait(`document.querySelector("[data-findings-line]") === null`);

	await press(browser, "[data-findings] summary");
	await press(browser, "[data-findings-repo-link]");
	await reads(browser, "[data-findings-repo]", "1 fixed, 3 left");
	await reads(browser, '[data-findings-left="clock"]', "You wrote: I sell nothing at night");
	await type(browser, "[data-findings-used-by]", "Two shops");
	await press(browser, "[data-findings-save]");
	await browser.wait(`document.querySelector("[data-findings-save]") === null`);
	await press(browser, '[data-findings-left="clock"] button');
	await reads(browser, "[data-findings-repo]", "1 fixed, 2 left");
	await press(browser, '[data-findings-rule="hold"]');
	await browser.wait(`document.querySelector('[data-findings-rule="hold"]').getAttribute("aria-checked") === "false"`);
	assert.deepEqual(browser.errors, []);
	assert.deepEqual(server.errors, []);
});

it("finds what can go from a command, and asks about one of the cuts", { skip: BROWSER_SKIP }, async () => {
	const cuts = [{ id: "options", title: "Options nobody sets", breaks: "Always the defaults", fixes: [fix(-12)] }];

	const { browser, server } = await sessionSaying([
		script(call("start", { title: "src/prices", mode: "cut" }), call("report", { findings: cuts })),
		"One can go.",
		"No, nobody does.",
		"It is gone.",
	]);

	await browser.type(BOX, "/simpl");
	await reads(browser, "[role=option]", "Find code that can go");
	await browser.evaluate(`document.querySelector("[role=option]").click()`);
	await reads(browser, BOX, "Find code that can go in");
	await say(browser, "src/prices", "One can go.");
	await press(browser, "[data-findings-open]");
	await reads(browser, "[data-findings]", "About 12 lines less");
	await press(browser, '[data-findings-row="options"] button');
	await press(browser, "[data-findings-ask]");
	await type(browser, "[data-findings-question]", "Does a script set them?");
	await press(browser, "[data-findings-one] + footer button[type=submit]");
	await reads(browser, "body", "About the finding “Options nobody sets”: Does a script set them?");
	await reads(browser, "body", "No, nobody does.");
	await press(browser, "[data-findings-card-go]");
	await reads(browser, "body", "Remove what I chose");
	assert.deepEqual(browser.errors, []);
	assert.deepEqual(server.errors, []);
});

it("is chosen in the Inbox, without opening the session", { skip: BROWSER_SKIP }, async () => {
	const fixed = script(call("fixed", { id: "twice", added: 15, removed: 0 }));
	const { browser, server } = await sessionSaying([REVIEW, "Three findings.", fixed, "It is fixed."]);
	await say(browser, "Review it", "Three findings.");
	await browser.click(INBOX);
	const row = `[...document.querySelectorAll("a, button")].find((e) => e.textContent.includes("2 worth fixing"))`;
	await browser.wait(row);
	await browser.evaluate(`${row}.click()`);
	await press(browser, '[data-findings-inbox] [data-findings-row="key"] [data-findings-pick="leave"]');
	await reads(browser, "[data-findings-inbox]", "1 more I would leave, 60 lines");
	await reads(browser, "[data-findings-inbox] [data-findings-go]", "Fix 1");
	await press(browser, "[data-findings-inbox] [data-findings-go]");
	await browser.wait(`document.querySelector("[data-findings-inbox]") === null`);
	const link = `[...document.querySelectorAll("a")].find((e) => e.textContent.includes("Pay page"))`;
	await browser.wait(link);
	await browser.evaluate(`${link}.click()`);
	await reads(browser, "body", "It is fixed.");
	assert.deepEqual(browser.errors, []);
	assert.deepEqual(server.errors, []);
});

it("writes on someone else's pull request what the person kept", { skip: BROWSER_SKIP }, async () => {
	const on = gitHubFor({ mine: false, title: "Show stock in the cart" });
	const findings = [{ ...FOUND[0], file: "settings.ts", line: 2, say: "Could it be off while it pays?" }, FOUND[1]];
	const review = script(call("start", { title: "PR 141", pull: 141 }), call("report", { findings }));
	const { browser, server } = await sessionSaying([review, "One is worth telling Marta."]);
	await say(browser, "Review pull request 141", "One is worth telling Marta.");
	await reads(browser, "[data-findings-line]", "2 findings, 1 to comment\nPull request 141");
	await press(browser, "[data-findings-line]");
	await reads(browser, "[data-findings]", "Show stock in the cart\nshop 141, by marta. 2 findings\nWorth a comment");
	await reads(browser, '[data-findings-row="twice"]', "settings.ts, line 2");
	await type(browser, '[data-findings-say="twice"]', " Thanks!");
	await press(browser, "[data-findings-approve]");
	await reads(browser, "[data-findings-go]", "Post 1 comment and approve");
	await browser.click("[data-findings-go]");
	await reads(browser, "[data-findings-said=true]", "Pay twice charges twice");
	const [[, posted] = []] = on.posts();
	assert.match(JSON.stringify(posted), /"event":"APPROVE".*Thanks!/);
	assert.deepEqual(browser.errors, []);
	assert.deepEqual(server.errors, []);
});

it("answers the comments on the person's own pull request", { skip: BROWSER_SKIP }, async () => {
	const comments = [
		["11", "Should we turn it off?"],
		["12", "Would a queue be cleaner here?"],
	] as const;

	const on = gitHubFor({ mine: true, comments });
	const queue = { ...FOUND[1], id: "queue", title: "Use a queue", leave: "It works without one", comment: "12" };

	const findings = [
		{ ...FOUND[0], comment: "11" },
		{ ...queue, say: "It would." },
	];

	const review = script(call("start", { title: "PR 142", pull: 142 }), call("report", { findings }));
	const fixed = script(call("fixed", { id: "twice", added: 15, removed: 0 }));
	const { browser, server } = await sessionSaying([review, "Two comments.", fixed, "It is fixed."]);
	await say(browser, "Go through the comments on 142", "Two comments.");
	await reads(browser, "[data-findings-line]", "2 comments, 1 to fix");
	await press(browser, "[data-findings-line]");
	await reads(browser, "[data-findings]", "Comments on your pull request\nshop 142. 2 comments, 1 worth fixing");
	await reads(browser, '[data-findings-row="queue"]', "rui: Would a queue be cleaner here?");
	await reads(browser, '[data-findings-row="queue"]', "Your reply to rui");
	await reads(browser, "[data-findings]", "1 fix, 1 reply\nReplies go out once the fixes are pushed");
	await reads(browser, "[data-findings-go]", "Fix 1, send 1 reply");
	await press(browser, "[data-findings-go]");
	await reads(browser, "body", "Then push it to pull request 142.");
	await reads(browser, "[data-findings-line]", "1 reply waits for the push");
	assert.deepEqual(on.posts(), []);
	await press(browser, "[data-findings-send]");
	await browser.wait(`document.querySelector("[data-findings-send]") === null`);
	assert.equal(on.posts().length, 1);
	assert.deepEqual(browser.errors, []);
	assert.deepEqual(server.errors, []);
});

function gitHubFor(pull: PullMade): GitHub {
	execFileSync("git", ["init", "-q"], { cwd: folder });
	execFileSync("git", ["remote", "add", "origin", "git@github.com:acme/shop.git"], { cwd: folder });
	gh = gitHub(pull);

	return gh;
}

function fix(lines: number): object {
	return { title: "Handle it", lines };
}

function call(tool: string, args: object): string {
	return `await tools.pedroklein__findings__review__${tool}(${JSON.stringify(args)});`;
}

function script(...calls: readonly string[]): string {
	return callAnswer("codemode", { code: calls.join("\n") });
}

async function sessionSaying(answers: readonly string[]): Promise<OpenedPage> {
	assert.ok(page);
	const opened = page;
	const by = { kind: "person", person: opened.as.person } as const;

	const { pi, home } = await opened.server.host.root(async (ctx) => {
		const things = await ctx.get(Things, {});
		const root = await things.pi({}, ctx);
		const at = { workspace: root, name: "Shop", input: { folder: ids.folder(folder) }, by };

		return { pi: root, home: (await makeWorkspace(things, Project, at, ctx)).workspace };
	}, context);

	const setup = { workspace: home, by: opened.as, script: answers };
	const provider = await testModelProvider(opened.server, setup, context);
	const model = { provider, model: ids.model("faux-1"), thinking: "off" } as const;

	const session = await opened.server.host.root(async (ctx) => {
		const at = { workspace: home, name: "Pay page", input: { model }, by };

		return sessionOf((await makeWorkspace(await ctx.get(Things, {}), SessionWorkspace, at, ctx)).workspace);
	}, context);

	await opened.open(targetPath([pi, home, session], { kind: "workspace", workspace: session }));
	await opened.browser.wait(`document.querySelector('[contenteditable="true"]')`);

	return opened;
}

type Browser = OpenedPage["browser"];

async function say(browser: Browser, text: string, answer: string): Promise<void> {
	await browser.type(BOX, text);
	await browser.click('button[aria-label="Send"]');
	await reads(browser, "body", answer);
}

async function press(browser: Browser, selector: string): Promise<void> {
	const found = `document.querySelector(${JSON.stringify(selector)})`;
	await browser.wait(`${found} && !${found}.disabled`);
	await browser.evaluate(`${found}.click()`);
}

async function type(browser: Browser, selector: string, text: string): Promise<void> {
	await browser.wait(`document.querySelector(${JSON.stringify(selector)})`);
	await browser.click(selector);
	await browser.call("Input.insertText", { text });
}

/** Waits until an element of `selector` reads `text`. */
async function reads(browser: Browser, selector: string, text: string): Promise<void> {
	await browser.wait(
		`[...document.querySelectorAll(${JSON.stringify(selector)})].some((e) => e.innerText.replace(/\\n+/g, "\\n").includes(${JSON.stringify(text)}))`,
	);
}
