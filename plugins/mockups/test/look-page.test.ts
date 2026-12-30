// What a mockup's screens are made of, on full pages of a real Pi Roam with the agent's own browser: a look with its
// parts, icons and charts, choices tried on it, a design system for a whole project, the agent's own eyes, and a built
// page beside its mockup.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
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
	SHOTS,
	TEST_MODEL_PROVIDER,
	TEST_PLACES,
} from "@earendil-works/pi-roam/v1/testing";
import { inMacWindow, isClearOfWindow, noErrors, press, reads, sessionSaying } from "../../../testing/session-page.ts";
import { STARTERS } from "../../../testing/starters.ts";
import { howToDraw } from "../src/guide.ts";

const ARTIFACTS = fileURLToPath(new URL("../../artifacts/", import.meta.url));
const ROOT = fileURLToPath(new URL("../", import.meta.url));
const VIEW = { width: 1440, height: 900, phone: false };
const LARGE = "[data-large]";
const DRAWN = `${LARGE} [data-canvas] iframe[data-drawn=true]`;
const EYES_SKIP = BROWSER_SKIP === false && !hasAgentBrowser() ? "agent-browser isn't installed" : BROWSER_SKIP;

const tool = (path: string, args: object): string =>
	`await tools.pedroklein__mockups__${path}(${JSON.stringify(args)})`;

const systemTool = (verb: string, args: object): string =>
	`await tools.pedroklein__artifacts__system__${verb}(${JSON.stringify(args)})`;

const GUIDE_VALUES = howToDraw("roam").match(/--semantic(-\w+)+/gu) ?? [];

const script = (...lines: readonly string[]) => callAnswer("codemode", { code: lines.join(";\n") });

let page: OpenedPage | undefined;
let site: Server | undefined;

beforeEach(async () => {
	if (BROWSER_SKIP === false) {
		page = await openPage(
			{ plugins: [ARTIFACTS, ROOT, TEST_MODEL_PROVIDER, TEST_PLACES], as: owner, viewport: VIEW },
			context,
		);
	}
});

afterEach(async () => {
	site?.close();
	site = undefined;
	await page?.close(context);
});

it("draws with a look, tries its choices, and shows its other version", { skip: BROWSER_SKIP }, async () => {
	const [overview, invoices] = STARTERS.work.screens;

	const { browser } = await sessionSaying(opened(), [
		script(
			tool("mockup__make", { title: "Tally", values: [{ name: "main", value: "#0b6b50" }] }),
			tool("mockup__look", {}),
		),
		script(tool("mockup__screen", { screen: "overview", ...overview })),
		script(tool("mockup__screen", { screen: "invoices", ...invoices })),
		"Two screens of Tally.",
	]);

	await browser.wait(`document.querySelectorAll("${DRAWN}").length === 2`);
	await browser.screenshot(join(SHOTS, "look-canvas.png"));
	await press(browser, "Dark");
	await browser.wait(`document.querySelectorAll("${DRAWN}").length === 2`);
	await browser.screenshot(join(SHOTS, "look-dark.png"));
	await press(browser, "Dark");
	await press(browser, "Design system");
	await browser.wait(`document.querySelectorAll("[data-system] iframe[data-drawn=true]").length > 8`);
	await browser.wait(`document.querySelector("[data-system] button[aria-pressed=true]").innerText.trim() === "Pine"`);
	await browser.screenshot(join(SHOTS, "look-system.png"));
	await press(browser, "Plum");
	await browser.wait(`document.querySelector("[data-system] button[aria-pressed=true]").innerText.trim() === "Plum"`);
	await press(browser, "Screens");
	await browser.wait(`document.querySelectorAll("${DRAWN}").length === 2`);
	await browser.screenshot(join(SHOTS, "look-tried.png"));
	noErrors(opened(), browser);
});

it("carries what people type from screen to screen in Play", { skip: BROWSER_SKIP }, async () => {
	const { browser } = await sessionSaying(opened(), [
		script(
			tool("mockup__make", { title: "Sign up", style: "phone" }),
			tool("mockup__look", {}),
			tool("mockup__screen", {
				screen: "name",
				title: "Name",
				width: 390,
				height: 500,
				html: `<label class="field">Name<input name="who" value="Ines"></label><button class="btn main" data-to="hello">Go on</button>`,
			}),
			tool("mockup__screen", {
				screen: "hello",
				title: "Hello",
				width: 390,
				height: 500,
				html: `<body data-scroll><h1>Hello <span data-value="who">you</span></h1><p style="height:900px">Long</p></body>`,
			}),
		),
		"Done.",
	]);

	await browser.wait(`document.querySelectorAll("${DRAWN}").length === 2`);
	await press(browser, "Play");
	await browser.wait(`document.querySelector("[data-player=name] iframe[data-drawn=true]")`);
	await inMacWindow(browser);
	await browser.size({ width: 1440, height: 560, phone: false });
	await browser.settled("[data-player] iframe");
	assert.ok(await isClearOfWindow(browser, "[data-player] iframe"), "the window's buttons cover the screen");
	await browser.size(VIEW);
	await browser.settled("[data-player] iframe");

	const { x, y } = await browser.evaluate<{ readonly x: number; readonly y: number }>(`(() => {
		const { x, y, width, height } = document.querySelector("[data-player] iframe").getBoundingClientRect();
		return { x: x + 50 * width / 390, y: y + 105 * height / 500 };
	})()`);

	for (const type of ["mousePressed", "mouseReleased"]) {
		await browser.call("Input.dispatchMouseEvent", { type, x, y, button: "left", clickCount: 1 });
	}

	await browser.wait(`document.querySelector("[data-player=hello] iframe[data-drawn=true]")`);
	await browser.screenshot(join(SHOTS, "look-play.png"));
	noErrors(opened(), browser);
});

it("lets Pi look at a screen and compare what was built", { skip: EYES_SKIP }, async () => {
	const pay = STARTERS.phone.screens[1];
	assert.ok(pay !== undefined);

	const built = pay.html
		.replace("Pay €126.40", "Pay now")
		.replaceAll(/ data-name="[^"]*"/gu, "")
		.replace('<div class="pair total">', '<div class="pair total" style="color:var(--ink-2);font-weight:400">');

	const url = await served(
		`<!doctype html><style>:root{${STARTERS.phone.tokens.map(({ name, value }) => `--${name}:${value}`).join(";")}}body{margin:0;min-height:100vh}${STARTERS.phone.css}.phone-foot .btn{height:40px}</style>${built}`,
	);

	const { browser } = await sessionSaying(opened(), [
		script(
			tool("mockup__make", { title: "Trailhead", style: "phone" }),
			tool("mockup__look", {}),
			tool("mockup__screen", { screen: "pay", ...pay }),
			`const seen = ${tool("mockup__see", { screen: "pay" })}`,
			`const small = ${tool("mockup__screen", { screen: "small", title: "Small", width: 390, height: 300, html: '<p style="color:#bbb">Faint</p><b style="display:block;width:40px">45 min</b><div style="height:22px;padding:6px;overflow:hidden"><div class="cut">Milo, a puppy</div><div class="cut">09:00, vaccine</div></div><p style="height:0;margin:0;overflow:hidden">Squeezed</p><i data-icon="nothing-like-it"></i>' })}`,
			`const wrong = ${tool("mockup__see", { screen: "small" })}`,
			'await tools.pedroklein__mockups__mockup__note({ screen: "small", text: wrong.wrong.join(", ") })',
			`const checked = ${tool("mockup__check", { screen: "pay", url })}`,
			"console.log(JSON.stringify({ seen: [seen.wrong, seen.image.data.length > 20000], wrong: wrong.wrong, checked: [checked.parts, checked.differ] }))",
		),
		"Checked.",
	]);

	await browser.wait(`document.querySelectorAll("${DRAWN}").length === 2`);
	await reads(browser, LARGE, '"45 min" breaks into 2 lines');
	await reads(browser, LARGE, '"09:00, vaccine" is cut off at the bottom');
	await reads(browser, LARGE, '"Squeezed" has no room at all');
	await press(browser, "Built");
	await reads(browser, "[data-built]", "parts differ");
	await browser.wait(`document.querySelector("[data-built] img")?.complete`);
	await browser.wait(`document.querySelector("[data-built] iframe[data-drawn=true]")`);
	await browser.screenshot(join(SHOTS, "look-built.png"));
	await reads(browser, "[data-built]", "3 of 22 parts differ");
	await reads(browser, "[data-built]", "says “Pay now”");
	await press(browser, "On top");
	await browser.wait(`document.querySelector("[data-built] iframe[data-drawn=true]")`);
	await browser.screenshot(join(SHOTS, "look-on-top.png"));
	noErrors(opened(), browser);
});

it("draws a plugin's parts in the other places of a session", { skip: BROWSER_SKIP }, async () => {
	const { browser } = await sessionSaying(opened(), [
		script(
			tool("mockup__make", { title: "Deploys", style: "none" }),
			tool("mockup__parts", {}),
			tool("mockup__screen", {
				screen: "spots",
				title: "Everywhere",
				look: "roam",
				html: `<div data-spot="chat"><strong>Deploy 1.4</strong><p style="margin:0;color:var(--semantic-color-text-secondary)">Waits for you</p></div>
<div data-spot="message-box"><ui-button hierarchy="secondary" density="compact">1 deploy waits</ui-button></div>
<div data-spot="sidebar"><ui-button hierarchy="tertiary">Deploys</ui-button></div>`,
			}),
			tool("mockup__screen", {
				screen: "asks",
				title: "Asks",
				look: "roam",
				html: `<style>i{${GUIDE_VALUES.map((name) => `x:var(${name})`).join(";")}}b{color:var(--semantic-colour)}</style><div data-spot="dialog"><ui-page-header.root><ui-page-header.title>Deploy now?</ui-page-header.title></ui-page-header.root><ui-chip><ui-chip.label>Ready</ui-chip.label></ui-chip><ui-meter.root value="40" max="100"><ui-meter.label>Half</ui-meter.label><ui-meter.track><ui-meter.indicator></ui-meter.indicator></ui-meter.track></ui-meter.root><ui-button hierarchy="primary">Deploy</ui-button></div><div data-spot="roof">No</div>`,
			}),
			`const wide = ${tool("mockup__screen", { screen: "wide", title: "Wide", look: "roam", html: `<table><tr>${"<td>deployment-of-a-service</td>".repeat(4)}</tr></table>` })}`,
			'await tools.pedroklein__mockups__mockup__note({ screen: "wide", text: wide.wrong.join("; ") })',
			`const seen = ${tool("mockup__see", { screen: "spots" })}`,
			`const asks = ${tool("mockup__see", { screen: "asks" })}`,
			`const wrong = asks.wrong.join("; ")`,
			tool("mockup__note", { screen: "asks", text: "TEXT" }).replace('"TEXT"', "wrong"),
		),
		"Drawn.",
	]);

	await browser.wait(`document.querySelectorAll("${DRAWN}").length === 3`);
	await reads(browser, LARGE, "px wider than its place: drop columns");

	await reads(
		browser,
		LARGE,
		'there is no spot "roof": there is chat, message-box, sidebar, dialog; there is no variable "--semantic-colour"',
	);

	assert.equal(
		await browser.evaluate(`document.querySelector("${LARGE}").textContent.includes("cut off on the right")`),
		false,
	);

	await browser.screenshot(join(SHOTS, "look-spots.png"));
	await press(browser, "Phone");
	await browser.wait(`document.querySelectorAll("${DRAWN}").length === 3`);
	await new Promise((done) => setTimeout(done, 1000));
	await browser.screenshot(join(SHOTS, "look-spots-phone.png"));
	noErrors(opened(), browser);
});

it("keeps a look for a whole project, and changes it there", { skip: BROWSER_SKIP }, async () => {
	const green = [{ name: "main", value: "#0b6b50" }];

	const { browser } = await sessionSaying(opened(), [
		script(
			systemTool("make", {
				name: "Trail look",
				from: "work",
				rules: [{ kind: "never", text: "Two main buttons." }],
			}),
			tool("mockup__make", { title: "Tally", values: green }),
			tool("mockup__look", {}),
			tool("mockup__screen", { screen: "overview", ...STARTERS.work.screens[0] }),
		),
		"Drawn with Trail look.",
	]);

	await browser.wait(`document.querySelectorAll("${DRAWN}").length === 1`);
	await press(browser, "Design system");
	await reads(browser, "[data-system]", "Trail look");
	await reads(browser, "[data-system]", "Two main buttons.");
	await browser.screenshot(join(SHOTS, "look-keep.png"));
	await press(browser, "Use in all of Trailhead");
	await reads(browser, "[data-system]", "Every session in Trailhead draws with it.");
	await press(browser, "Plum");
	await press(browser, "Change it for all of Trailhead");
	await reads(browser, "[data-system]", "Every session in Trailhead draws with it.");
	await browser.wait(`document.querySelector("[data-system] button[aria-pressed=true]").innerText.trim() === "Plum"`);
	noErrors(opened(), browser);
});

function opened(): OpenedPage {
	assert.ok(page !== undefined, "no page is open");

	return page;
}

async function served(html: string): Promise<string> {
	const server = createServer((_request, response) => {
		response.setHeader("Content-Type", "text/html; charset=utf-8").end(html);
	});

	site = server;

	await new Promise<void>((done) => {
		server.listen(0, "127.0.0.1", done);
	});

	return `http://127.0.0.1:${String((server.address() as AddressInfo).port)}/`;
}

function hasAgentBrowser(): boolean {
	try {
		execFileSync("agent-browser", ["--version"], { stdio: "ignore" });

		return true;
	} catch {
		return false;
	}
}
