// Mockups as people meet them, on full pages of a real Pi Roam: the tab beside the chat, the large view with a comment
// that goes with the next message, a plugin's part on Pi Roam's own pages, and three people on one mockup.
import assert from "node:assert/strict";
import { join } from "node:path";
import { afterEach, beforeEach, it } from "node:test";
import { setTimeout as sleep } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import {
	BACKGROUND_CONTEXT as context,
	participant,
	SIGN_IN_STORAGE,
	viewer,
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
import { noErrors, press, reads, sessionSaying } from "../../../testing/session-page.ts";
import { HUTS, NEXT } from "./huts.ts";

const ARTIFACTS = fileURLToPath(new URL("../../artifacts/", import.meta.url));
const ROOT = fileURLToPath(new URL("../", import.meta.url));
const VIEW = { width: 1440, height: 900, phone: false };
const LARGE = "[data-large]";
const CARD = "[data-mockup-card]";
const DRAWN = "[data-canvas] iframe[data-drawn=true]";

const call = (verb: string, args: object): string =>
	`await tools.pedroklein__mockups__mockup__${verb}(${JSON.stringify(args)});`;

/** The tab beside the canvas that isn't shown: the comments, or from there the chat. */
const OTHER_TAB = `${LARGE} [role="tab"][aria-selected="false"]`;
const ZOOM = `document.querySelector("${LARGE}").innerText.match(/\\d+%/)[0]`;

const script = (...calls: readonly string[]) => callAnswer("codemode", { code: calls.join("\n") });

const HUT_BOOKING = [
	script(call("make", { title: "Hut booking", style: "none" }), call("look", {})),
	...HUTS.map((hut) => script(call("screen", hut))),
	script(call("note", { screen: "map-first", text: "I left search out." })),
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

it("opens by itself once, and again from its card or its tab", { skip: BROWSER_SKIP }, async () => {
	const { browser } = await sessionSaying(opened(), [
		...HUT_BOOKING,
		"I’d take B.",
		...NEXT.map((next) => script(call("screen", next))),
		script(call("show", {})),
		"The button says the price.",
	]);

	const large = `document.querySelectorAll("${LARGE} ${DRAWN}").length`;
	await browser.wait(`${large} === 5`);
	await reads(browser, "[data-chat]", "I’d take B.");
	await browser.click(`${LARGE} button[aria-label="Close"]`);
	await browser.wait(`document.querySelector("${LARGE}") === null`);
	await reads(browser, CARD, "5 screens");
	await browser.wait(`document.querySelectorAll("${CARD} iframe[data-drawn=true]").length === 3`);
	await browser.screenshot(join(SHOTS, "mockup-card.png"));

	await browser.type('[contenteditable="true"]', "Let people choose beds");
	await browser.click('button[aria-label="Send"]');
	await reads(browser, CARD, "2 screens changed");
	assert.ok(await browser.evaluate<boolean>(`document.querySelector("${LARGE}") === null`), "it opened again");

	await press(browser, "Open");
	await browser.wait(`${large} === 6`);
	await press(browser, "Make small");
	await browser.wait(`document.querySelectorAll("[data-artifact] ${DRAWN}").length === 6`);
	await browser.screenshot(join(SHOTS, "mockup-tab.png"));
	assert.ok(await browser.evaluate<boolean>(`document.body.innerText.includes("I’d take B.")`), "the chat is gone");
	await press(browser, "Open large");
	await browser.wait(`${large} === 6`);
	noErrors(opened(), browser);
});

it("leaves one card for each round, however often Pi shows it", { skip: BROWSER_SKIP }, async () => {
	const { browser } = await sessionSaying(opened(), [
		...HUT_BOOKING,
		script(call("show", {})),
		script(call("show", {})),
		"I’d take B.",
		...NEXT.map((next) => script(call("screen", next))),
		script(call("show", {})),
		script(call("show", {})),
		"The button says the price.",
	]);

	const cards = `[...document.querySelectorAll("${CARD}")].map((e) => e.innerText.match(/\\d+ screens?( changed)?/)?.[0]).join()`;
	await reads(browser, "[data-chat]", "I’d take B.");
	await browser.click(`${LARGE} button[aria-label="Close"]`);
	await browser.wait(`${cards} === "5 screens"`);
	await browser.type('[contenteditable="true"]', "Let people choose beds");
	await browser.click('button[aria-label="Send"]');
	await reads(browser, "body", "The button says the price.");
	await browser.wait(`${cards} === "6 screens,2 screens changed"`);
	noErrors(opened(), browser);
});

it("keeps a comment closed that was closed while it was being added", { skip: BROWSER_SKIP }, async () => {
	const { browser } = await sessionSaying(opened(), [...HUT_BOOKING, "I’d take B."]);

	await browser.wait(`document.querySelectorAll("${LARGE} ${DRAWN}").length === 5`);
	await reads(browser, "[data-chat]", "I’d take B.");
	await pressPart(browser, "map-first", { x: 0.5, y: 0.9 });
	await browser.type("[data-aside] textarea", "Say what it costs, too.");

	await browser.evaluate(`(() => {
		[...document.querySelectorAll("[data-aside] button")].find((e) => e.innerText === "Add").click();
		window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
	})()`);

	await reads(browser, "[data-chat]", "1 comment not sent");
	await sleep(500);
	assert.ok(await browser.evaluate<boolean>(`document.querySelector("[data-aside]") === null`), "the comment opened");
});

it("lets people change and remove what they said", { skip: BROWSER_SKIP }, async () => {
	const { browser } = await sessionSaying(opened(), [...HUT_BOOKING, "I’d take B."]);
	await browser.wait(`document.querySelectorAll("${LARGE} ${DRAWN}").length === 5`);
	await reads(browser, "[data-chat]", "I’d take B.");
	await comment(browser, "map-first", { x: 0.5, y: 0.9 }, "Say what it costs, too.");
	await browser.click(`${LARGE} [data-comment]`);
	await reply(browser, "In euros.");
	await pressKey(browser, "Enter", 13);
	await reads(browser, "[data-aside]", "In euros.");

	await press(browser, "Edit", "[data-aside]");
	const field = `document.querySelector("[data-aside] textarea")`;
	await browser.wait(`${field}?.value === "Say what it costs, too."`);
	await pressEscape(browser);
	await browser.wait(`${field} === null && document.querySelector("[data-aside]")`);
	await press(browser, "Edit", "[data-aside]");
	await browser.wait(field);
	await browser.type("[data-aside] textarea", " Per night.");
	await browser.screenshot(join(SHOTS, "mockup-comment-edit.png"));
	await press(browser, "Save", "[data-aside]");
	await reads(browser, "[data-aside] [data-said]", "edited");
	await reads(browser, "[data-aside] [data-said]", "Per night.");
	assert.ok(await browser.evaluate<boolean>(`${field} === null`), "it is still being changed");

	const said = `[...document.querySelectorAll("[data-aside] [data-said]")].map((e) => e.innerText)`;
	await press(browser, "Remove", "[data-aside] [data-said]:last-child");
	await reads(browser, "[data-aside]", "Remove this reply?");
	await browser.screenshot(join(SHOTS, "mockup-comment-remove.png"));
	await press(browser, "Remove", "[data-aside] [data-said]:last-child");
	await browser.wait(`${said}.length === 1 && ${said}[0].includes("Per night.")`);

	await press(browser, "Remove", "[data-aside]");
	await reads(browser, "[data-aside]", "Remove this comment?");
	await press(browser, "Keep", "[data-aside]");
	await press(browser, "Remove", "[data-aside]");
	await reads(browser, "[data-aside]", "Remove this comment?");
	await press(browser, "Remove", "[data-aside]");
	await browser.wait(`!document.querySelector("[data-aside], ${LARGE} [data-comment], ${LARGE} [data-unsent]")`);
	noErrors(opened(), browser);
});

it("zooms as far as the fingers pinch in WebKit, where they are", { skip: BROWSER_SKIP }, async () => {
	const { browser } = await sessionSaying(opened(), [...HUT_BOOKING, "I’d take B."]);
	await browser.wait(`document.querySelectorAll("${LARGE} ${DRAWN}").length === 5`);
	await reads(browser, "[data-chat]", "I’d take B.");
	const before = await inCanvas(browser, "[data-screen]");
	assert.ok(before.left > 40 && before.top > 40 && before.right < before.width - 40, "there is no room around them");

	// Chromium has no such events.
	await browser.evaluate(`(() => {
		const canvas = document.querySelector("${LARGE} [data-canvas]");
		const { left, top } = document.querySelector('${LARGE} [data-screen="list-first"]').getBoundingClientRect();
		for (const [type, scale] of [["gesturestart", 1], ["gesturechange", 1.5], ["gesturechange", 2], ["gestureend", 2]]) {
			canvas.dispatchEvent(Object.assign(new Event(type, { cancelable: true }), { scale, clientX: left, clientY: top }));
		}
	})()`);

	const after = await inCanvas(browser, "[data-screen]");
	assert.ok(Math.abs((after.right - after.left) / (before.right - before.left) - 2) < 0.02, "it isn't twice as large");
	assert.ok(Math.abs(after.left - before.left) < 1 && Math.abs(after.top - before.top) < 1, "it moved away");
	noErrors(opened(), browser);
});

it("brings any edge to the middle, and never loses the screens", { skip: BROWSER_SKIP }, async () => {
	const { browser } = await sessionSaying(opened(), [...HUT_BOOKING, "I’d take B."]);
	await browser.wait(`document.querySelectorAll("${LARGE} ${DRAWN}").length === 5`);
	await reads(browser, "[data-chat]", "I’d take B.");
	const all = "[data-screen], h2, [data-note]";
	await wheel(browser, { deltaY: -200, modifiers: 2 });

	for (const [deltaX, deltaY, edge, whole] of [
		[-20_000, 0, "left", "width"],
		[20_000, 0, "right", "width"],
		[0, -20_000, "top", "height"],
		[0, 20_000, "bottom", "height"],
	] as const) {
		await wheel(browser, { deltaX, deltaY });
		const now = await inCanvas(browser, all);
		assert.ok(Math.abs(now[edge] - now[whole] / 2) < 30, `its ${edge} isn't in the middle: ${JSON.stringify(now)}`);
	}

	noErrors(opened(), browser);
});

it("zooms by keys, and onto a box dragged with Ctrl", { skip: BROWSER_SKIP }, async () => {
	const { browser } = await sessionSaying(opened(), [...HUT_BOOKING, "I’d take B."]);
	await browser.wait(`document.querySelectorAll("${LARGE} ${DRAWN}").length === 5`);
	await reads(browser, "[data-chat]", "I’d take B.");
	const zoom = async () => Number.parseInt(await browser.evaluate<string>(ZOOM), 10);
	const first = await zoom();
	const whole = await inCanvas(browser, "[data-screen]");
	await browser.evaluate(`document.querySelector("${LARGE} [data-canvas]").focus()`);

	await pressKey(browser, "+", 187);
	assert.ok(Math.abs((await zoom()) / first - 1.25) < 0.05, "+ doesn't zoom in");
	await pressKey(browser, "-", 189);
	await pressKey(browser, "-", 189);
	assert.ok(Math.abs((await zoom()) / first - 0.8) < 0.05, "- doesn't zoom out");
	await pressKey(browser, "0", 48);
	assert.deepEqual(await inCanvas(browser, "[data-screen]"), whole);

	const canvas = await browser.box(`${LARGE} [data-canvas]`);
	const pay = `${LARGE} [data-screen="pay"]`;
	const { x, y, width, height } = await browser.box(pay);

	const drag = async (...types: readonly string[]): Promise<void> => {
		for (const type of types) {
			const isEnd = type !== "mousePressed";

			await browser.call("Input.dispatchMouseEvent", {
				type,
				x: x + (isEnd ? width : 0),
				y: y + (isEnd ? height : 0),
				button: "left",
				buttons: type === "mouseReleased" ? 0 : 1,
				clickCount: 1,
				modifiers: 2,
			});
		}
	};

	await drag("mousePressed", "mouseMoved");
	await pressEscape(browser);
	await drag("mouseReleased");
	assert.equal(await zoom(), first, "Escape didn't take the box away");
	assert.ok(await browser.evaluate<boolean>(`document.querySelector("${LARGE}") !== null`), "Escape closed the view");

	await drag("mousePressed", "mouseMoved", "mouseReleased");
	const shown = await browser.box(pay);

	assert.ok(
		Math.abs(Math.max(shown.width / canvas.width, shown.height / canvas.height) - 1) < 0.02,
		"it doesn't fill it",
	);

	assert.ok(Math.abs(shown.x + shown.width / 2 - canvas.x - canvas.width / 2) < 2, "it isn't in the middle");
	assert.ok(await browser.evaluate<boolean>(`document.querySelector("[data-aside]") === null`), "it opened a comment");

	await comment(browser, "pay", { x: 0.5, y: 0.5 }, "2 + 2 - 0");
	const after = await zoom();
	await browser.click(`${LARGE} [data-comment]`);
	await reply(browser, "1 + 0 - 1");
	assert.equal(await zoom(), after, "typing zoomed");
	noErrors(opened(), browser);
});

it("keeps names, picks and headings apart, however small it is drawn", { skip: BROWSER_SKIP }, async () => {
	const { browser } = await sessionSaying(opened(), [...HUT_BOOKING, "I’d take B."]);
	await browser.wait(`document.querySelectorAll("${LARGE} ${DRAWN}").length === 5`);

	for (let step = 0; step < 12; step += 1) {
		const over = await browser.evaluate<readonly string[]>(`(() => {
			const boxes = [...document.querySelectorAll("${LARGE} [data-canvas] :is(h2, header > span, header > button, [data-drawn])")]
				.filter((e) => e.checkVisibility())
				.map((e) => ({ name: e.innerText || e.title, box: e.getBoundingClientRect() }));
			return boxes.flatMap((a, at) => boxes.slice(at + 1).filter((b) =>
				Math.min(a.box.right, b.box.right) - Math.max(a.box.left, b.box.left) > 1 &&
				Math.min(a.box.bottom, b.box.bottom) - Math.max(a.box.top, b.box.top) > 1).map((b) => a.name + " / " + b.name));
		})()`);

		assert.deepEqual(over, [], `at ${await browser.evaluate<string>(ZOOM)}`);
		await wheel(browser, { deltaY: 60, modifiers: 2 });
	}

	noErrors(opened(), browser);
});

it("keeps each page where one left it, and a comment in the window", { skip: BROWSER_SKIP }, async () => {
	const [hut] = HUTS;

	const { browser } = await sessionSaying(opened(), [
		...HUT_BOOKING,
		script(call("screen", { ...hut, screen: "map-page", page: "Map" })),
		"I’d take B.",
	]);

	await reads(browser, "[data-chat]", "I’d take B.");
	await press(browser, "Page 1", LARGE);
	await browser.wait(`document.querySelectorAll("${LARGE} ${DRAWN}").length === 5`);
	await comment(browser, "map-first", { x: 0.5, y: 0.9 }, "Say what it costs, too.");
	await browser.click(`${LARGE} [data-comment]`);
	await reads(browser, "[data-aside]", "Resolve");

	for (const deltaX of [-400, 400, 400, 300]) {
		await wheel(browser, { deltaX });
		const { left, right, width } = await inCanvas(browser, "[data-aside]");
		assert.ok(left >= 0 && right <= width, `it is cut off: ${JSON.stringify({ left, right, width })}`);
	}

	await wheel(browser, { deltaY: -400, modifiers: 2 });
	const zoom = await browser.evaluate<string>(ZOOM);
	await press(browser, "Map", LARGE);
	await browser.wait(`document.querySelector('${LARGE} [data-screen="map-page"] [data-drawn=true]')`);
	assert.notEqual(await browser.evaluate<string>(ZOOM), zoom);
	const { left, right, top, bottom, width, height } = await inCanvas(browser, "[data-screen]");
	assert.ok(left >= 0 && top >= 0 && right <= width && bottom <= height, "the other page isn't in view");
	await press(browser, "Page 1", LARGE);
	await browser.wait(`${ZOOM} === ${JSON.stringify(zoom)}`);
	noErrors(opened(), browser);
});

it("sends a comment and a pick with a message, and shows what changed", { skip: BROWSER_SKIP }, async () => {
	const { browser } = await sessionSaying(opened(), [
		...HUT_BOOKING,
		"I’d take B.",
		...NEXT.map((next) => script(call("screen", next))),
		"The button says the price.",
	]);

	await browser.wait(`document.querySelectorAll("${LARGE} ${DRAWN}").length === 5`);
	await reads(browser, "[data-chat]", "I’d take B.");

	await press(browser, "Pick B", LARGE);
	await pressPart(browser, "map-first", { x: 0.5, y: 0.9 });
	await browser.type("[data-aside] textarea", "Say what it costs, too.");
	await browser.screenshot(join(SHOTS, "mockup-comment.png"));
	await press(browser, "Add", "[data-aside]");
	await reads(browser, "[data-aside]", "Resolve");
	await reads(browser, `${LARGE} [contenteditable="true"]`, "Picked B");
	await press(browser, "Add to this message", LARGE);
	await reads(browser, `${LARGE} [contenteditable="true"]`, "1 comment");
	await browser.wait(`!document.querySelector("${LARGE} [data-unsent]")`);

	await pressEscape(browser);
	await browser.wait(`!document.querySelector("[data-aside]")`);

	assert.ok(
		await browser.evaluate<boolean>(`document.querySelector("${LARGE}") !== null`),
		"Escape closed the whole view",
	);

	await browser.type(`${LARGE} [contenteditable="true"]`, "Let people choose beds");
	await browser.click(`${LARGE} button[aria-label="Send"]`);
	await reads(browser, "[data-chat]", "The button says the price.");
	await browser.wait(`document.querySelectorAll("${LARGE} ${DRAWN}").length === 6`);
	await reads(browser, `${LARGE} [data-screen="map-first"]`, "Changed");
	await reads(browser, `${LARGE} [data-screen="choose-beds"]`, "New");
	await browser.screenshot(join(SHOTS, "mockup-large.png"));

	await press(browser, "Show before");
	await browser.wait(`!document.querySelector('${LARGE} [data-screen="choose-beds"]')`);
	noErrors(opened(), browser);
});

it("sends the ticked comments together, and lists where each one stands", { skip: BROWSER_SKIP }, async () => {
	const { browser } = await sessionSaying(opened(), [
		...HUT_BOOKING,
		"I’d take B.",
		script(
			"const read = await tools.pedroklein__mockups__mockup__read({});",
			"const [, comment] = /Comment (\\S+) on/.exec(read);",
			'await tools.pedroklein__mockups__mockup__reply({ comment, text: "Done. I got " + read.split("\\n").filter((e) => /Comment \\S+ on/.test(e) && !e.includes("not sent")).length + "." });',
		),
		"Both are done.",
	]);

	await browser.wait(`document.querySelectorAll("${LARGE} ${DRAWN}").length === 5`);
	await reads(browser, "[data-chat]", "I’d take B.");
	await comment(browser, "map-first", { x: 0.5, y: 0.9 }, "Say what it costs, too.");
	await comment(browser, "dates-first", { x: 0.5, y: 0.3 }, "Grey out the full nights.");
	await comment(browser, "booked", { x: 0.5, y: 0.53 }, "Keep this one back.");
	await reads(browser, `${LARGE} [data-unsent]`, "3 comments not sent");
	await browser.click(OTHER_TAB);
	await reads(browser, "[data-send-comments]", "Send 3 comments to Pi");
	await untick(browser, "Keep this one back.");
	await reads(browser, "[data-send-comments]", "Send 2 comments to Pi");
	await browser.type("[data-comments] form textarea, [data-comments] form input", "Start with the button.");
	await browser.click("[data-send-comments]");
	await reads(browser, "[data-comments]", "Done. I got 2.");

	const list = await browser.evaluate<string>(`document.querySelector("[data-comments]").innerText`);

	const order = [
		"Not sent yet",
		"Keep this one back.",
		"Sent to Pi",
		"Grey out",
		"Answered by Pi",
		"Say what it costs",
	];

	assert.deepEqual(
		order.toSorted((a, b) => list.indexOf(a) - list.indexOf(b)),
		order,
		list,
	);

	assert.ok(!list.includes("Send 2 comments"));
	await browser.click(OTHER_TAB);
	await reads(browser, "[data-chat]", "Start with the button.");

	assert.ok(
		await browser.evaluate<boolean>(`!document.querySelector("${LARGE} [data-unsent]")`),
		"a comment kept back was offered again",
	);

	await browser.click(OTHER_TAB);
	await reads(browser, "[data-comments]", "Check in from 15:00. The code for the…, on Booked");

	for (const text of ["Keep this one back.", "Grey out the full nights.", "Say what it costs, too."]) {
		await browser.evaluate(
			`[...document.querySelectorAll("[data-row]")].find((e) => e.innerText.includes(${JSON.stringify(text)})).click()`,
		);

		await reads(browser, "[data-aside]", text);
		await press(browser, "Resolve", "[data-aside]");
		await browser.wait(`!document.querySelector("[data-aside]")`);
	}

	await reads(browser, "[data-comments]", "Nothing is open.");
	await press(browser, "Resolved 3", "[data-comments]");
	await browser.click("[data-row]");
	await reads(browser, "[data-aside]", "Open again");

	assert.equal(
		await browser.evaluate(
			`[...document.querySelectorAll("${LARGE} [data-comment]")].map((e) => e.innerText + e.querySelectorAll("svg").length).join()`,
		),
		"1",
	);

	noErrors(opened(), browser);
});

it("keeps a long thread readable, its newest words first", { skip: BROWSER_SKIP }, async () => {
	const { browser } = await sessionSaying(opened(), [
		...HUT_BOOKING,
		"I’d take B.",
		script(
			"const [, comment] = /Comment (\\S+) on/.exec(await tools.pedroklein__mockups__mockup__read({}));",
			"for (let n = 1; n <= 60; n += 1) {",
			'await tools.pedroklein__mockups__mockup__reply({ comment, text: "Reply " + n + ". " + (n === 60 ? "All of it, word for word. ".repeat(80) : "") });',
			"}",
		),
		"That was a lot.",
	]);

	await browser.wait(`document.querySelectorAll("${LARGE} ${DRAWN}").length === 5`);
	await reads(browser, "[data-chat]", "I’d take B.");
	await comment(browser, "map-first", { x: 0.5, y: 0.9 }, "Say what it costs, too.");
	await browser.click(OTHER_TAB);
	await browser.click("[data-send-comments]");
	await reads(browser, "[data-comments]", "60 replies");
	const large = await browser.evaluate<string>(ZOOM);
	await browser.click("[data-row]");
	await reads(browser, "[data-aside]", "Reply 60.");
	const said = `[...document.querySelectorAll("[data-aside] [data-said]")].map((e) => e.innerText)`;
	const thread = `document.querySelector("[data-thread]")`;
	await browser.wait(`${said}.length === 11 && ${said}[1].includes("Reply 51.")`);

	await browser.wait(
		`${thread}.scrollHeight - ${thread}.scrollTop - ${thread}.clientHeight < 2 && ${thread}.scrollTop > 0`,
	);

	const fits = await browser.evaluate<boolean>(`(() => {
		const aside = document.querySelector("[data-aside]").getBoundingClientRect();
		const reply = [...document.querySelectorAll("[data-aside] button")].find((e) => e.innerText === "Reply").getBoundingClientRect();
		const stage = document.querySelector("${LARGE} [data-canvas]").getBoundingClientRect();
		return aside.top >= stage.top && aside.bottom <= stage.bottom && reply.bottom <= aside.bottom;
	})()`);

	assert.ok(fits, "the thread doesn't fit");
	await browser.screenshot(join(SHOTS, "mockup-long-thread.png"));
	await press(browser, "Show all of it", "[data-aside]");
	const { x, y, width, height } = await browser.box("[data-thread]");
	const before = await browser.evaluate<number>(`${thread}.scrollTop`);

	await browser.call("Input.dispatchMouseEvent", {
		type: "mouseWheel",
		x: x + width / 2,
		y: y + height / 2,
		deltaX: 0,
		deltaY: -5000,
	});

	await browser.wait(`${thread}.scrollTop < ${String(before)}`);
	assert.equal(await browser.evaluate(ZOOM), large, "the wheel zoomed the canvas");
	await press(browser, "Show 30 earlier replies", "[data-aside]");
	await browser.wait(`${said}.length === 41`);
	await press(browser, "Show 20 earlier replies", "[data-aside]");
	await browser.wait(`${said}.length === 61 && ${said}[1].includes("Reply 1.")`);
	noErrors(opened(), browser);
});

it("asks someone in a thread, who answers from their Inbox, and Pi at once", { skip: BROWSER_SKIP }, async () => {
	const { browser, path, home } = await sessionSaying(opened(), [...HUT_BOOKING, "I’d take B.", "On it."]);
	const ana = await enter("Ana", participant, home);
	await ana.open(`${opened().origin}${path}`);
	await browser.wait(`document.querySelectorAll("${LARGE} ${DRAWN}").length === 5`);
	await reads(browser, "[data-chat]", "I’d take B.");
	await comment(browser, "map-first", { x: 0.5, y: 0.9 }, "Say what it costs, too.");
	await browser.click(OTHER_TAB);
	await reads(browser, "[data-send-comments]", "Send 1 comment to Pi");
	await browser.click("[data-row]");
	await reply(browser, "@an");
	await reads(browser, "[data-aside] [role=option]", "Ana");
	await pressKey(browser, "Enter", 13);
	await browser.call("Input.insertText", { text: "for groups too?" });
	await reads(browser, "[data-aside]", "Ana gets this in their Inbox");
	await pressKey(browser, "Enter", 13);
	await reads(browser, "[data-aside]", "Waits for Ana");
	await browser.wait(`!document.querySelector("[data-send-comments]")`);

	await ana.click('[aria-label^="Inbox"]');
	const question = `[...document.querySelectorAll("main a, main button")].find((e) => e.innerText.includes("for groups too?"))`;
	await ana.wait(question);
	await ana.evaluate(`${question}.click()`);
	await ana.wait(`document.querySelector("[data-asked] iframe[data-drawn=true]")`);
	await press(ana, "Open in Hut booking", "[data-asked]");
	await reads(ana, `${LARGE} [data-aside]`, "for groups too?");
	await press(ana, "Close", `${LARGE} [data-aside]`);
	await press(ana, "Close", LARGE);
	await ana.wait(`!document.querySelector("${LARGE}")`);
	await ana.wait(question);
	await ana.evaluate(`${question}.click()`);
	await ana.type("[data-asked] textarea", "Yes, from six people on.");
	await press(ana, "Answer", "[data-asked]");
	await ana.wait(`!document.querySelector("[data-asked]")`);

	await reads(browser, "[data-aside]", "Yes, from six people on.");
	await reads(browser, "[data-send-comments]", "Send 1 comment to Pi");
	await reply(browser, "@Pi what do you think?");
	await reads(browser, "[data-aside]", "Pi answers this comment now");
	await press(browser, "Reply", "[data-aside]");
	await reads(browser, "[data-aside]", "Sent to Pi. No answer yet.");
	await reads(browser, "[data-comments]", "Sent to Pi");
	await browser.click(OTHER_TAB);
	await reads(browser, "[data-chat]", "On it.");

	for (const each of [browser, ana]) {
		noErrors(opened(), each);
	}
});

it("lets the chat beside it be made wider and narrower", { skip: BROWSER_SKIP }, async () => {
	const { browser } = await sessionSaying(opened(), [
		...HUT_BOOKING,
		"I’d take B.",
		script(call("make", { title: "Trail map", style: "none" }), call("screen", { ...HUTS[0], screen: "trail" })),
		"And the map.",
	]);

	await browser.wait(`document.querySelectorAll("${LARGE} ${DRAWN}").length === 5`);
	const line = `${LARGE} [role="separator"]`;
	const chat = async () => Math.round((await browser.box(`${LARGE} [data-chat]`)).width);
	const says = (name: string) => `Number(document.querySelector('${line}')?.getAttribute("aria-${name}"))`;
	const widthIs = async (width: number) => browser.wait(`${says("valuenow")} === ${String(width)}`);
	const view = `document.querySelector('${LARGE} [data-screen="map-first"]').getBoundingClientRect().toJSON()`;
	const first = await browser.evaluate<number>(says("valuenow"));
	const { x: left, y } = await browser.box(line);
	// Its middle, where a drag starts.
	const from = left + 0.5;
	const before = await browser.evaluate(view);

	await browser.drag(line, from - 200, y + 300, async () => {
		await widthIs(first + 200);
		assert.deepEqual(await browser.evaluate(view), before, "the canvas moved during the drag");
	});

	await widthIs(first + 200);
	await browser.drag(line, from + 60, y + 300);
	await widthIs(first - 60);
	await browser.drag(line, 5, y + 300);
	const widest = await browser.evaluate<number>(says("valuemax"));
	await widthIs(widest);
	assert.equal(Math.round((await browser.box(`${LARGE} [data-canvas]`)).width), 400);
	await browser.drag(line, VIEW.width - 25, y + 300);
	await widthIs(300);
	assert.equal(await chat(), 299, "the line takes one pixel");

	await browser.evaluate(`document.querySelector('${line}').focus()`);
	await pressKey(browser, "ArrowLeft", 37);
	await widthIs(316);
	await pressKey(browser, "ArrowRight", 39);
	await widthIs(300);
	await browser.drag(line, from - 200, y + 300);
	const chosen = first + 200;
	await widthIs(chosen);

	await browser.type(`${LARGE} [contenteditable="true"]`, "Now the map");
	await browser.click(`${LARGE} button[aria-label="Send"]`);
	await reads(browser, "[data-chat]", "And the map.");
	await browser.reload();
	await browser.wait(`document.querySelector('${LARGE}')`);
	await widthIs(chosen);
	await press(browser, "Close", LARGE);
	await browser.wait(`document.querySelector("${LARGE}") === null`);

	const trail = `[...document.querySelectorAll("${CARD}")].find((e) => e.innerText.includes("Trail map"))`;
	await browser.wait(trail);
	await browser.evaluate(`${trail}.querySelector("button").click()`);

	await browser.wait(`document.querySelectorAll("${LARGE} ${DRAWN}").length === 1`);
	await widthIs(chosen);

	await browser.size({ ...VIEW, width: 900 });
	await browser.wait(`${says("valuenow")} < ${String(chosen)} && ${says("valuenow")} === ${says("valuemax")}`);

	const [stage, tools] = await Promise.all(
		["[data-canvas]", '[role="toolbar"]:has([aria-label="Zoom out"])'].map(async (e) => browser.box(`${LARGE} ${e}`)),
	);

	assert.ok(stage && tools && tools.x >= stage.x && tools.x + tools.width <= stage.x + 400, "the tools don't fit");
	await browser.screenshot(join(SHOTS, "mockup-narrow.png"));
	await browser.size(VIEW);
	await widthIs(chosen);
	const { x, y: top } = await browser.box(line);

	for (const clickCount of [1, 2]) {
		for (const type of ["mousePressed", "mouseReleased"]) {
			await browser.call("Input.dispatchMouseEvent", { type, x, y: top + 300, button: "left", clickCount });
		}
	}

	await widthIs(first);
	await pressEscape(browser);
	await browser.wait(`document.querySelector("${LARGE}") === null`);
	noErrors(opened(), browser);
});

it("draws a plugin's part on Pi Roam's own pages", { skip: BROWSER_SKIP }, async () => {
	const html = `<ui-field.root><ui-field.label>Find a routine</ui-field.label><ui-input placeholder="Name"></ui-input></ui-field.root>
		<ui-button hierarchy="primary" icon-start="Add" data-name="New">New routine</ui-button><ui-buton>Import</ui-buton>`;

	const { browser } = await sessionSaying(opened(), [
		script(
			call("make", { title: "Routines" }),
			call("parts", {}),
			call("screen", { screen: "list", title: "The list", look: "roam", html }),
		),
		"Here it is.",
		// What the agent reads of it goes on a note, where the page shows it.
		script(
			"const read = await tools.pedroklein__mockups__mockup__read({});",
			'await tools.pedroklein__mockups__mockup__note({ screen: "list", text: read.match(/Wrong: .*/)[0] });',
		),
		"I see.",
	]);

	await reads(browser, "[data-chat]", "Here it is.");

	for (const name of ["Session", "Session, dark", "Start page", "Phone"]) {
		await press(browser, name, LARGE);
		await browser.wait(`document.querySelectorAll("${LARGE} [data-canvas] iframe").length === 1`);
		await browser.wait(`document.querySelector("${LARGE} ${DRAWN}")`);
		await browser.screenshot(join(SHOTS, `mockup-roam-${name.toLowerCase().replaceAll(/\W+/gu, "-")}.png`));
	}

	await browser.type(`${LARGE} [contenteditable="true"]`, "Look at it");
	await browser.click(`${LARGE} button[aria-label="Send"]`);
	await reads(browser, LARGE, "Wrong: there is no part <ui-buton>");
	await press(browser, "Make small");
	await browser.wait(`document.querySelector("${LARGE}") === null`);
	noErrors(opened(), browser);
});

it("shows people each other, and lets a viewer only look", { skip: BROWSER_SKIP }, async () => {
	const { browser, path, home } = await sessionSaying(opened(), [...HUT_BOOKING, "I’d take B."]);
	const [ana, leo] = await Promise.all([enter("Ana", participant, home), enter("Leo", viewer, home)]);
	const all = [browser, ana, leo];

	await Promise.all(
		all.map(async (each) => {
			if (each !== browser) {
				await each.open(`${opened().origin}${path}`);
				await press(each, "Open");
			}

			await each.wait(`document.querySelectorAll("${LARGE} ${DRAWN}").length === 5`);
		}),
	);

	await reads(browser, LARGE, "3 here");
	assert.ok(await leo.evaluate<boolean>(`document.querySelector('${LARGE} [contenteditable="true"]') === null`));

	assert.ok(
		await leo.evaluate<boolean>(
			`![...document.querySelectorAll("${LARGE} button")].some((e) => e.innerText === "Note")`,
		),
	);

	await pressPart(ana, "map-first", { x: 0.5, y: 0.9 });
	await ana.type("[data-aside] textarea", "Say what it costs, too.");

	assert.ok(
		await browser.evaluate<boolean>(`!document.body.innerText.includes("Say what it costs")`),
		"a draft was shown",
	);

	await press(ana, "Add", "[data-aside]");
	await Promise.all([browser, leo].map(async (each) => each.click(`${LARGE} [data-comment]`)));
	await Promise.all([browser, leo].map(async (each) => reads(each, "[data-aside]", "Ana\n\nSay what it costs, too.")));
	await reads(browser, "[data-aside]", "Pi hasn’t heard this yet.");
	await pressEscape(browser);

	await press(browser, "3 here", LARGE);

	await browser.evaluate(
		`[...document.querySelectorAll("li")].find((e) => e.innerText.startsWith("A\\nAna") || e.innerText.includes("Ana")).querySelector("button").click()`,
	);

	await reads(browser, LARGE, "You see what Ana sees");
	await press(ana, "Zoom in", LARGE);
	const seen = await ana.evaluate<string>(ZOOM);
	await browser.wait(`${ZOOM} === ${JSON.stringify(seen)}`);
	await browser.screenshot(join(SHOTS, "mockup-people.png"));

	for (const each of all) {
		noErrors(opened(), each);
	}
});

it("stands in one column on a phone", { skip: BROWSER_SKIP }, async () => {
	const { browser } = await sessionSaying(opened(), [...HUT_BOOKING, "I’d take B."]);
	await browser.wait(`document.querySelectorAll("${LARGE} ${DRAWN}").length === 5`);
	await reads(browser, "[data-chat]", "I’d take B.");
	await comment(browser, "map-first", { x: 0.5, y: 0.9 }, "Say what it costs, too.");
	await press(browser, "Make small");
	await browser.size(PHONE);
	await press(browser, "Hut booking");

	const left = (screen: string) =>
		`document.querySelector('[data-artifact] [data-screen="${screen}"]').getBoundingClientRect().left`;

	await browser.wait(`${left("list-first")} > 0 && ${left("list-first")} === ${left("map-first")}`);
	await browser.screenshot(join(SHOTS, "mockup-phone.png"));

	await browser.click("[data-artifact] [data-list-comments]");
	await reads(browser, "[data-artifact]", "Comments on Hut booking");
	await browser.screenshot(join(SHOTS, "mockup-phone-comments.png"));
	await press(browser, "Say what it costs, too.", "[data-artifact]");
	await reads(browser, "[data-aside]", "Pi hasn’t heard this yet.");
	await browser.screenshot(join(SHOTS, "mockup-phone-thread.png"));
	await browser.click("[data-artifact] [data-list-comments]");
	await press(browser, "Back to the mockup", "[data-artifact]");
	await browser.wait(`!document.querySelector("[data-comments]")`);
	noErrors(opened(), browser);
});

function opened(): OpenedPage {
	assert.ok(page);

	return page;
}

/** Someone else's browser, signed in. */
async function enter(name: string, role: "participant" | "viewer", home: WorkspaceId): Promise<Browser> {
	const { server, origin } = opened();
	const who = await person(server, { name, in: [home], role }, context);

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

/** Presses a screen with the mouse, at a share of its width and height. */
async function pressPart(
	browser: Browser,
	screen: string,
	at: { readonly x: number; readonly y: number },
): Promise<void> {
	const { x, y } = await browser.evaluate<{ readonly x: number; readonly y: number }>(`(() => {
		const { x, y, width, height } = document.querySelector('${LARGE} [data-screen="${screen}"]').getBoundingClientRect();
		return { x: x + width * ${String(at.x)}, y: y + height * ${String(at.y)} };
	})()`);

	for (const type of ["mousePressed", "mouseReleased"]) {
		await browser.call("Input.dispatchMouseEvent", { type, x, y, button: "left", clickCount: 1 });
	}

	await browser.wait(`document.querySelector("[data-aside] textarea")`);
}

/** What these take together of the canvas, in its own pixels. */
async function inCanvas(browser: Browser, selector: string) {
	return browser.evaluate<Readonly<Record<"left" | "top" | "right" | "bottom" | "width" | "height", number>>>(`(() => {
		const canvas = document.querySelector("${LARGE} [data-canvas]");
		const { left, top, width, height } = canvas.getBoundingClientRect();
		const boxes = [...canvas.querySelectorAll(${JSON.stringify(selector)})].map((e) => e.getBoundingClientRect());
		return {
			left: Math.min(...boxes.map((e) => e.left)) - left,
			top: Math.min(...boxes.map((e) => e.top)) - top,
			right: Math.max(...boxes.map((e) => e.right)) - left,
			bottom: Math.max(...boxes.map((e) => e.bottom)) - top,
			width,
			height,
		};
	})()`);
}

/** Turns the wheel over the canvas's corner, and waits until the canvas was drawn with it. */
async function wheel(
	browser: Browser,
	by: { readonly deltaX?: number; readonly deltaY?: number; readonly modifiers?: number },
): Promise<void> {
	const { x, y } = await browser.box(`${LARGE} [data-canvas]`);

	await browser.call("Input.dispatchMouseEvent", {
		type: "mouseWheel",
		x: x + 20,
		y: y + 20,
		deltaX: 0,
		deltaY: 0,
		...by,
	});

	await browser.evaluate("new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)))");
}

/** Writes a comment on a part of a screen, and closes it. */
async function comment(
	browser: Browser,
	screen: string,
	at: { readonly x: number; readonly y: number },
	text: string,
): Promise<void> {
	await pressPart(browser, screen, at);
	await browser.type("[data-aside] textarea", text);
	await press(browser, "Add", "[data-aside]");
	await reads(browser, "[data-aside] [data-said]", text);
	await press(browser, "Close", "[data-aside]");
	await browser.wait(`!document.querySelector("[data-aside]")`);
}

/** Writes a reply in the thread that is open. */
async function reply(browser: Browser, text: string): Promise<void> {
	await press(browser, "Reply", "[data-aside]");
	await browser.wait(`document.querySelector("[data-aside] textarea")`);
	await browser.type("[data-aside] textarea", text);
}

async function untick(browser: Browser, text: string): Promise<void> {
	const box = `[...document.querySelectorAll("[data-comments] li")].find((e) => e.innerText.includes(${JSON.stringify(text)})).querySelector("[role=checkbox], input")`;
	await browser.evaluate(`${box}.click()`);
}

async function pressEscape(browser: Browser): Promise<void> {
	await pressKey(browser, "Escape", 27);
}

async function pressKey(browser: Browser, key: string, windowsVirtualKeyCode: number): Promise<void> {
	for (const type of ["keyDown", "keyUp"]) {
		await browser.call("Input.dispatchKeyEvent", { type, key, code: key, windowsVirtualKeyCode });
	}
}
