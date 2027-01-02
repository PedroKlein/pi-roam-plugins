// An explainer as people meet it, on full pages of a real Pi Roam: its card, the large view, asking for more on a part,
// where a part comes from, the tab and a phone.
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, it } from "node:test";
import { fileURLToPath } from "node:url";
import { BACKGROUND_CONTEXT as context } from "@earendil-works/pi-roam/v1";
import {
	BROWSER_SKIP,
	callAnswer,
	type OpenedPage,
	openPage,
	owner,
	PHONE,
	SHOTS,
	TEST_MODEL_PROVIDER,
	TEST_PLACES,
} from "@earendil-works/pi-roam/v1/testing";
import { inMacWindow, isClearOfWindow, noErrors, press, reads, sessionSaying } from "../../../testing/session-page.ts";
import { MORE, NOTES, PARTS, SAVES } from "./kept-work.ts";
import { pointAt } from "./point-at.ts";

const ARTIFACTS = fileURLToPath(new URL("../../artifacts/", import.meta.url));
const ROOT = fileURLToPath(new URL("../", import.meta.url));
const VIEW = { width: 1440, height: 900, phone: false };
const LARGE = "[data-large]";
const CARD = "[data-explainer-card]";
const COLUMN = `${LARGE} [data-column]`;
const DRAWN = "iframe[data-drawn=true]";
const NAME = "How Pi keeps your work";

const call = (verb: string, args: object): string =>
	`await tools.pedroklein__explainers__explainer__${verb}(${JSON.stringify(args)});`;

const script = (...calls: readonly string[]) => callAnswer("codemode", { code: calls.join("\n") });

const EXPLAINED = [
	script(call("make", { title: NAME, values: [{ name: "main", value: "#1240e0" }] }), call("look", {})),
	script(
		call("record", { recording: "saves", file: "saves.json", how: "node record.mjs > saves.json", of: [] }),
		...PARTS.map((part) => call("part", part)),
	),
	script(call("show", {})),
	"Two parts. I recorded the first one, and only read the notes for the second.",
];

/** Whether the mark for Save 5 leaves the button it is about free: its ring is drawn 6 pixels around it. */
const IS_BESIDE = `(() => {
	const mark = document.querySelector('[aria-label="Ask about Save 5"]').getBoundingClientRect();
	const ring = document.querySelector('[data-piece="saves"] [data-hint]').getBoundingClientRect();
	return mark.bottom <= ring.top + 10 || mark.top >= ring.bottom - 10;
})()`;

/** Whether a card's picture has a size: after a reload the card is there before what it shows. */
const pictureOf = (card: string): string =>
	`document.querySelector("${card} ${DRAWN}")?.getBoundingClientRect().height > 100`;

let page: OpenedPage | undefined;
let folder: string;

beforeEach(async () => {
	folder = mkdtempSync(join(tmpdir(), "explainer-"));
	writeFileSync(join(folder, "saves.json"), JSON.stringify(SAVES));
	writeFileSync(join(folder, "tasks.md"), NOTES);

	if (BROWSER_SKIP === false) {
		page = await openPage(
			{ plugins: [ARTIFACTS, ROOT, TEST_MODEL_PROVIDER, TEST_PLACES], as: owner, viewport: VIEW },
			context,
		);
	}
});

afterEach(async () => {
	await page?.close(context);
	rmSync(folder, { recursive: true });
});

it("opens by itself with its parts, and leaves a card", { skip: BROWSER_SKIP }, async () => {
	const { browser, path } = await sessionSaying(opened(), EXPLAINED, folder);
	await browser.wait(`document.querySelectorAll("${COLUMN} ${DRAWN}").length === 2`);
	await reads(browser, `${LARGE} [data-chat]`, "Two parts.");
	await reads(browser, `${LARGE} nav`, "Pull the plug");
	await browser.screenshot(join(SHOTS, "explainer-large.png"));
	await inMacWindow(browser);
	assert.ok(await isClearOfWindow(browser, LARGE), "the window's buttons cover it");
	await browser.screenshot(join(SHOTS, "explainer-mac.png"));

	await browser.click(`${LARGE} button[aria-label="Close"]`);
	await reads(browser, CARD, "2 parts, 1 of them recorded");
	await browser.wait(pictureOf(CARD));
	await opened().open(path);
	await browser.wait(pictureOf(CARD));
	await browser.screenshot(join(SHOTS, "explainer-card.png"));
	noErrors(opened(), browser);

	await browser.call("Page.addScriptToEvaluateOnNewDocument", {
		source: `const load = fetch; window.fetch = async (url, ...more) => {
			if (String(url).endsWith("/kit")) throw new Error("offline");
			return load(url, ...more);
		}`,
	});

	await opened().open(path);
	await reads(browser, CARD, "can’t be shown");
});

it("grows where somebody asks", { skip: BROWSER_SKIP }, async () => {
	const answer = script(
		`const [, id] = /Comment (\\S+) on Save 5/.exec(await tools.pedroklein__explainers__explainer__read({}));`,
		`await tools.pedroklein__explainers__explainer__part({ ...${JSON.stringify(MORE)}, answers: id });`,
	);

	const { browser } = await sessionSaying(opened(), [...EXPLAINED, answer, "It is below the picture."], folder);
	await browser.wait(`document.querySelectorAll("${COLUMN} ${DRAWN}").length === 2`);
	await reads(browser, `${LARGE} [data-chat]`, "Two parts.");
	await pointAt(browser, "saves", "Save 5");
	assert.ok(await browser.evaluate<boolean>(IS_BESIDE), "the mark hides what one points at");
	await press(browser, "Ask about Save 5", COLUMN);
	await browser.wait(`document.querySelector("[data-aside] textarea")`);
	await browser.screenshot(join(SHOTS, "explainer-ask.png"));
	await press(browser, "Explain this", "[data-aside]");

	await browser.wait(`document.querySelector('[data-piece="saves"] [data-piece="save-5"] ${DRAWN}')`);
	await reads(browser, `${LARGE} nav`, "What save 5 wrote");
	await reads(browser, `${LARGE} nav em`, "New");
	await browser.wait(`document.querySelector("[data-comment]") === null`);
	await browser.screenshot(join(SHOTS, "explainer-grown.png"));

	await press(browser, "Fold away What save 5 wrote", COLUMN);
	await browser.wait(`document.querySelector('[data-piece="save-5"]') === null`);
	await press(browser, "Show What save 5 wrote", COLUMN);
	await browser.wait(`document.querySelector('[data-piece="save-5"] ${DRAWN}')`);
	noErrors(opened(), browser);
});

it("says where a part comes from, and when that changed", { skip: BROWSER_SKIP }, async () => {
	const { browser } = await sessionSaying(opened(), EXPLAINED, folder);
	await browser.wait(`document.querySelectorAll("${COLUMN} ${DRAWN}").length === 2`);
	await reads(browser, `${LARGE} [data-chat]`, "Two parts.");
	await reads(browser, '[data-sources="plug"]', "Read in tasks.md");
	await browser.click(`${LARGE} button[aria-label="Close"]`);
	writeFileSync(join(folder, "tasks.md"), NOTES.replace("again", "from its last save"));

	await press(browser, "Open", CARD);
	await reads(browser, '[data-sources="saves"]', "tasks.md changed since");
	await browser.wait(`document.querySelectorAll("${COLUMN} ${DRAWN}").length === 2`);
	await browser.settled('[data-sources="saves"]');
	await browser.click('[data-sources="saves"] > button');
	await reads(browser, '[data-sources="saves"]', "node record.mjs");
	await press(browser, "Show the recording", '[data-sources="saves"]');
	await reads(browser, '[data-sources="saves"] pre', "generation");
	await press(browser, "Hide the recording", '[data-sources="saves"]');
	await browser.screenshot(join(SHOTS, "explainer-sources.png"));

	const inkOn = `getComputedStyle(document.querySelector('[data-sources="saves"] > button')).color`;
	const ink = await browser.evaluate<string>(inkOn);
	await browser.colorScheme("dark");
	await browser.screenshot(join(SHOTS, "explainer-light-in-dark.png"));
	assert.equal(await browser.evaluate(inkOn), ink, "the page stays light, and so does what is on it");
	await browser.colorScheme("light");
	await press(browser, "Check it again", '[data-sources="saves"]');
	await reads(browser, `${COLUMN} output`, "Pi is explaining");
	noErrors(opened(), browser);
});

it("fits a tab beside the chat, and a phone", { skip: BROWSER_SKIP }, async () => {
	const { browser } = await sessionSaying(opened(), EXPLAINED, folder);
	await browser.wait(`document.querySelectorAll("${COLUMN} ${DRAWN}").length === 2`);
	await press(browser, "Make small");
	await browser.wait(`document.querySelectorAll("[data-column] ${DRAWN}").length === 2`);
	await browser.screenshot(join(SHOTS, "explainer-tab.png"));

	await browser.size(PHONE);
	await press(browser, "Open large");
	await browser.wait(`document.querySelectorAll("${COLUMN} ${DRAWN}").length === 2`);
	await browser.screenshot(join(SHOTS, "explainer-phone.png"));
	assert.equal(await browser.evaluate(`document.documentElement.scrollWidth <= innerWidth`), true);
	noErrors(opened(), browser);
});

function opened(): OpenedPage {
	assert.ok(page);

	return page;
}

/** Moves the mouse over a part's drawing until it is over what is named so. */
