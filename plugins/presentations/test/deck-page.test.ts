// A deck as people meet it, on full pages of a real Pi Roam: its card, the large view with comments, the tab, a phone,
// presenting to someone who watches, and the pages a PDF is made of.
import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, it } from "node:test";
import { fileURLToPath } from "node:url";
import {
	BACKGROUND_CONTEXT as context,
	participant,
	SIGN_IN_STORAGE,
	type WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { SignIns } from "@earendil-works/pi-roam/v1/server/sign-in";
import {
	BROWSER_SKIP,
	Browser,
	callAnswer,
	type OpenedPage,
	openPage,
	owner,
	PHONE,
	person,
	SHOTS,
	TEST_MODEL_PROVIDER,
	TEST_PLACES,
} from "@earendil-works/pi-roam/v1/testing";
import { inMacWindow, isClearOfWindow, noErrors, press, reads, sessionSaying } from "../../../testing/session-page.ts";
import { LATE_BUS } from "./late-bus.ts";

const ARTIFACTS = fileURLToPath(new URL("../../artifacts/", import.meta.url));
const ROOT = fileURLToPath(new URL("../", import.meta.url));
const VIEW = { width: 1440, height: 900, phone: false };
const LARGE = "[data-large]";
const CARD = "[data-deck-card]";
const STAGE = `${LARGE} [data-stage]`;
const DRAWN = "iframe[data-drawn=true]";
const NAME = "The last bus leaves too early";

const call = (verb: string, args: object): string =>
	`await tools.pedroklein__presentations__deck__${verb}(${JSON.stringify(args)});`;

const script = (...calls: readonly string[]) => callAnswer("codemode", { code: calls.join("\n") });

const TALK = [
	script(call("make", { title: NAME, minutes: 10, values: [{ name: "main", value: "#1d4f7c" }] }), call("look", {})),
	script(...LATE_BUS.map((slide) => call("slide", slide))),
	script(call("show", {})),
	"Six slides, about ten minutes.",
];

let page: OpenedPage | undefined;
let others: Browser[] = [];

beforeEach(async () => {
	if (BROWSER_SKIP === false) {
		page = await openPage(
			{ plugins: [ARTIFACTS, ROOT, TEST_MODEL_PROVIDER, TEST_PLACES], as: owner, viewport: VIEW },
			context,
		);
	}
});

afterEach(async () => {
	await Promise.all(others.map(async (each) => each.close()));
	others = [];
	await page?.close(context);
});

it("opens by itself with its slides, and leaves a card", { skip: BROWSER_SKIP }, async () => {
	const { browser, path } = await sessionSaying(opened(), TALK);

	await browser.wait(`document.querySelectorAll("${LARGE} nav ${DRAWN}").length === 6`);
	await reads(browser, `${LARGE} [data-chat]`, "Six slides");
	await onSlide(browser, "cover");
	await key(browser, "ArrowRight");
	await onSlide(browser, "claim");
	await reads(browser, `${STAGE} [data-notes]`, "Let them count the dots");
	await browser.screenshot(join(SHOTS, "deck-large.png"));

	await press(browser, "All slides", STAGE);
	await browser.wait(`document.querySelectorAll("${STAGE} nav ${DRAWN}").length === 6`);
	await browser.screenshot(join(SHOTS, "deck-all.png"));
	await browser.click(`${STAGE} [data-small-slide="chart"]`);
	await onSlide(browser, "chart");

	await browser.click(`${LARGE} button[aria-label="Close"]`);
	await reads(browser, CARD, "6 slides, about 10 minutes");
	await browser.wait(`document.querySelectorAll("${CARD} ${DRAWN}").length === 6`);

	await opened().open(path);
	await browser.wait(`document.querySelector("${CARD} ${DRAWN}")?.getBoundingClientRect().height > 100`);
	await browser.screenshot(join(SHOTS, "deck-card.png"));
	noErrors(opened(), browser);
});

it("keeps a comment on a part of a slide, in the large view and in the tab", { skip: BROWSER_SKIP }, async () => {
	const { browser } = await sessionSaying(opened(), TALK);

	await browser.wait(`document.querySelectorAll("${LARGE} nav ${DRAWN}").length === 6`);
	await browser.click(`${LARGE} [data-small-slide="chart"]`);
	await onSlide(browser, "chart");
	await pressPart(browser, "chart", { x: 0.25, y: 0.6 });
	await reads(browser, "[data-aside]", "Boardings by hour");
	await browser.type("[data-aside] textarea", "Count people, not boardings.");
	await press(browser, "Add", "[data-aside]");
	await reads(browser, "[data-aside]", "Count people");
	await browser.screenshot(join(SHOTS, "deck-comment.png"));
	await browser.wait(`document.querySelector('${LARGE} [data-small-slide="chart"] [role=img]')?.innerText === "1"`);

	await press(browser, "Make small");
	await browser.wait(`document.querySelector("[data-compact] ${DRAWN}")`);
	await browser.click('[data-compact] [data-small-slide="chart"]');
	await reads(browser, "[data-compact]", "Count people, not boardings.");
	await reads(browser, "[data-compact]", "Send 1 comment to Pi");
	await browser.screenshot(join(SHOTS, "deck-tab.png"));
	noErrors(opened(), browser);
});

it("shows others the presenter's slide, and lets them look around", { skip: BROWSER_SKIP }, async () => {
	const { browser, path, home } = await sessionSaying(opened(), TALK);
	await browser.wait(`document.querySelectorAll("${LARGE} nav ${DRAWN}").length === 6`);
	const ana = await signedIn("Ana", home);
	await ana.open(`${opened().origin}${path}`);
	await reads(ana, CARD, NAME);

	await inMacWindow(browser);
	await inMacWindow(ana);
	await press(browser, "Present", LARGE);
	await browser.wait(`document.querySelector("[data-presenter=cover] ${DRAWN}")`);
	assert.ok(await isClearOfWindow(browser, "[data-presenter] > *"), "the window's buttons cover the notes");
	await reads(ana, "output", "is presenting");
	await press(ana, "Watch");
	await browser.wait(`document.querySelector("[data-presenter]").innerText.includes("Ana is watching")`);
	await ana.wait(`document.querySelector('[data-watch=following] [data-slide=cover] ${DRAWN}')`);

	assert.ok(await isClearOfWindow(ana, "[data-watch] > *"), "the window's buttons cover the slide");

	await key(browser, "PageDown");
	await key(browser, "PageDown");
	await ana.wait(`document.querySelector('[data-watch=following] [data-slide=chart] ${DRAWN}')`);

	await browser.wait(
		`document.querySelector("[data-presenter=chart]").innerText.includes("Next: One more bus an hour")`,
	);

	await browser.screenshot(join(SHOTS, "deck-presenter.png"));
	await ana.screenshot(join(SHOTS, "deck-watch.png"));

	await press(ana, "Comment", "[data-watch]");
	await pressPart(ana, "chart", { x: 0.25, y: 0.6 });
	await ana.type("[data-watch] [data-aside] textarea", "Which gate is this?");
	await press(ana, "Add", "[data-watch] [data-aside]");
	await reads(ana, "[data-watch] [data-aside]", "Which gate is this?");
	assert.equal(await ana.evaluate(`document.querySelectorAll("[data-watch] [data-comment]").length`), 1);
	await ana.screenshot(join(SHOTS, "deck-watch-comment.png"));
	await press(ana, "Comment", "[data-watch] footer");
	await ana.wait(`document.querySelector("[data-watch] :is([data-comment], [data-aside])") === null`);

	await press(ana, "Look around");
	await key(ana, "ArrowLeft");
	await ana.wait(`document.querySelector('[data-watch=alone] [data-slide=claim]')`);
	await ana.screenshot(join(SHOTS, "deck-around.png"));
	await browser.wait(`document.querySelector("[data-presenter=chart]")`);

	await ana.evaluate(
		`[...document.querySelectorAll("[data-watch] button")].find((e) => e.innerText.startsWith("Back to")).click()`,
	);

	await ana.wait(`document.querySelector('[data-watch=following] [data-slide=chart]')`);

	await press(browser, "Stop", "[data-presenter]");
	await ana.wait(`document.querySelector("[data-watch]") === null`);
	noErrors(opened(), browser);
	assert.deepEqual(ana.errors, []);
});

it("fits a phone", { skip: BROWSER_SKIP }, async () => {
	const { browser } = await sessionSaying(opened(), TALK);
	await browser.wait(`document.querySelectorAll("${LARGE} nav ${DRAWN}").length === 6`);
	await browser.size(PHONE);
	await browser.wait(`document.querySelector("${LARGE} [data-compact] ${DRAWN}")`);
	await browser.click(`${LARGE} [data-small-slide="chart"]`);
	await reads(browser, `${LARGE} [data-notes]`, "Route 4 is the only one");
	await browser.wait(`document.querySelectorAll("${LARGE} ${DRAWN}").length === 7`);
	await browser.screenshot(join(SHOTS, "deck-phone.png"));
	assert.equal(await browser.evaluate(`document.documentElement.scrollWidth <= innerWidth`), true);
	await press(browser, "Present", LARGE);
	await browser.wait(`document.querySelector("[data-presenter=chart] ${DRAWN}")`);
	await browser.screenshot(join(SHOTS, "deck-phone-presenter.png"));
	noErrors(opened(), browser);
});

it("prints each slide on a page of its own, and nothing else", { skip: BROWSER_SKIP }, async () => {
	await opened().browser.call("Page.addScriptToEvaluateOnNewDocument", {
		source: `if (window !== top) window.print = () => {
			top.postMessage({ printed: document.documentElement.outerHTML }, "*");
			setTimeout(() => dispatchEvent(new Event("afterprint")), 100);
		}`,
	});

	const { browser } = await sessionSaying(opened(), TALK);
	await browser.wait(`document.querySelectorAll("${LARGE} nav ${DRAWN}").length === 6`);

	await browser.evaluate(
		`void addEventListener("message", ({ data }) => { if (data.printed) Object.assign(window, { printed: data.printed, printedAs: document.title }); })`,
	);

	await press(browser, "PDF", LARGE);
	await browser.wait(`window.printed !== undefined && document.querySelector("[data-print]") === null`);
	const html = await browser.evaluate<string>("window.printed");
	assert.equal(await browser.evaluate("window.printedAs"), NAME);
	assert.notEqual(await browser.evaluate("document.title"), NAME);
	noErrors(opened(), browser);

	const paper = await Browser.start();
	others.push(paper);

	const { frameTree } = (await paper.call("Page.getFrameTree")) as { frameTree: { frame: { id: string } } };
	await paper.call("Page.setDocumentContent", { frameId: frameTree.frame.id, html });
	await paper.wait(`document.readyState === "complete"`);

	assert.deepEqual(
		await paper.evaluate(
			`[...document.querySelectorAll("iframe")].map((frame) => frame.contentDocument.querySelector("h1") !== null)`,
		),
		LATE_BUS.map(() => true),
	);

	const printed = await paper.call("Page.printToPDF", { preferCSSPageSize: true, printBackground: true });

	const pdf = Buffer.from((printed as { readonly data: string }).data, "base64");
	writeFileSync(join(SHOTS, "deck.pdf"), pdf);
	const pages = pdf.toString("latin1");
	assert.equal(pages.match(/\/Type\s*\/Page\b/gu)?.length, 6);
	assert.match(pages, /\/FontDescriptor/u, "the pages have no words on them");
	assert.deepEqual([...new Set(pages.match(/\/MediaBox\s*\[[^\]]*\]/gu))], ["/MediaBox [0 0 960 540]"]);
});

function opened(): OpenedPage {
	assert.ok(page);

	return page;
}

async function onSlide(browser: Browser, slide: string): Promise<void> {
	const frames = `document.querySelectorAll('${STAGE} [data-slide="${slide}"] iframe')`;
	await browser.wait(`${frames}.length === 1 && ${frames}[0].dataset.drawn === "true"`);
}

async function key(browser: Browser, name: string): Promise<void> {
	await browser.evaluate(
		`void document.activeElement.dispatchEvent(new KeyboardEvent("keydown", { key: ${JSON.stringify(name)}, bubbles: true, cancelable: true }))`,
	);
}

/** Someone else's browser, signed in. */
async function signedIn(name: string, home: WorkspaceId): Promise<Browser> {
	const { server, origin } = opened();
	const who = await person(server, { name, in: [home], role: participant }, context);

	const { token } = await server.host.root(
		async (ctx) =>
			(await ctx.get(SignIns, {})).issue(
				{ person: who.person, name, provider: "test", subject: who.person, label: "test", kind: "browser" },
				ctx,
			),
		context,
	);

	const browser = await Browser.start();
	others.push(browser);
	await browser.open(`${origin}/_pi-roam/signed-in`);
	await browser.size(VIEW);
	await browser.evaluate(`localStorage.setItem(${JSON.stringify(SIGN_IN_STORAGE)}, ${JSON.stringify(token)})`);

	return browser;
}

/** Presses a slide with the mouse, at a share of its width and height. */
async function pressPart(
	browser: Browser,
	slide: string,
	at: { readonly x: number; readonly y: number },
): Promise<void> {
	const { x, y } = await browser.evaluate<{ readonly x: number; readonly y: number }>(`(() => {
		const { x, y, width, height } = document.querySelector(':is(${STAGE}, [data-watch]) [data-slide="${slide}"]').getBoundingClientRect();
		return { x: x + width * ${String(at.x)}, y: y + height * ${String(at.y)} };
	})()`);

	for (const type of ["mousePressed", "mouseReleased"]) {
		await browser.call("Input.dispatchMouseEvent", { type, x, y, button: "left", clickCount: 1 });
	}

	await browser.wait(`document.querySelector("[data-aside] textarea")`);
}
