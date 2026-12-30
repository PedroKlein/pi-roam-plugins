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
import { HUTS, NEXT } from "./huts.ts";
import { noErrors, press, reads, sessionSaying } from "./session-page.ts";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const VIEW = { width: 1440, height: 900, phone: false };
const LARGE = "[data-large]";
const CARD = "[data-mockup-card]";
const DRAWN = "[data-canvas] iframe[data-drawn=true]";

const call = (verb: string, args: object): string =>
	`await tools.pedroklein__mockups__mockup__${verb}(${JSON.stringify(args)});`;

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
		page = await openPage({ plugins: [ROOT, TEST_MODEL_PROVIDER, TEST_PLACES], as: owner, viewport: VIEW }, context);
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
	await browser.wait(`document.querySelectorAll("[data-mockup] ${DRAWN}").length === 6`);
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
	await pressPart(browser, "map-first", { x: 0.5, y: 0.9 });
	await browser.type("[data-aside] textarea", "Say what it costs, too.");

	await browser.evaluate(`(() => {
		[...document.querySelectorAll("[data-aside] button")].find((e) => e.innerText === "Add").click();
		window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
	})()`);

	await reads(browser, "[data-chat]", "1 comment");
	await sleep(500);
	assert.ok(await browser.evaluate<boolean>(`document.querySelector("[data-aside]") === null`), "the comment opened");
});

it("sends a comment and a pick with the next message, and shows what changed", { skip: BROWSER_SKIP }, async () => {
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
	await reads(browser, "[data-chat]", "Picked B, 1 comment");
	await reads(browser, "[data-aside]", "Resolve");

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
	await reads(browser, "[data-chat]", "1 comment, from Ana");
	await pressEscape(browser);

	await press(browser, "3 here", LARGE);

	await browser.evaluate(
		`[...document.querySelectorAll("li")].find((e) => e.innerText.startsWith("A\\nAna") || e.innerText.includes("Ana")).querySelector("button").click()`,
	);

	await reads(browser, LARGE, "You see what Ana sees");
	await press(ana, "Zoom in", LARGE);
	const zoom = `document.querySelector("${LARGE}").innerText.match(/\\d+%/)[0]`;
	const seen = await ana.evaluate<string>(zoom);
	await browser.wait(`${zoom} === ${JSON.stringify(seen)}`);
	await browser.screenshot(join(SHOTS, "mockup-people.png"));

	for (const each of all) {
		noErrors(opened(), each);
	}
});

it("stands in one column on a phone", { skip: BROWSER_SKIP }, async () => {
	const { browser } = await sessionSaying(opened(), [...HUT_BOOKING, "I’d take B."]);
	await browser.wait(`document.querySelectorAll("${LARGE} ${DRAWN}").length === 5`);
	await press(browser, "Make small");
	await browser.size(PHONE);
	await press(browser, "Hut booking");

	const left = (screen: string) =>
		`document.querySelector('[data-mockup] [data-screen="${screen}"]').getBoundingClientRect().left`;

	await browser.wait(`${left("list-first")} > 0 && ${left("list-first")} === ${left("map-first")}`);
	await browser.screenshot(join(SHOTS, "mockup-phone.png"));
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

async function pressEscape(browser: Browser): Promise<void> {
	await pressKey(browser, "Escape", 27);
}

async function pressKey(browser: Browser, key: string, windowsVirtualKeyCode: number): Promise<void> {
	for (const type of ["keyDown", "keyUp"]) {
		await browser.call("Input.dispatchKeyEvent", { type, key, code: key, windowsVirtualKeyCode });
	}
}
