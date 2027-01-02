// What a person does in the Browser pane: driving the page, answering its dialogs, and what the pane says when there is
// no browser to show.
import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { it } from "node:test";
import { BROWSER_SKIP, PHONE, SHOTS } from "@earendil-works/pi-roam/v1/testing";
import { browsing, PAGE_SKIP, site, TOOLS, until } from "./browsing.ts";

const FORM = `<title>Sign in</title><input id=name style="font-size:30px"><p id=heard></p><div style="height:4000px"></div>
<script>addEventListener("mousemove", () => { document.querySelector("#heard").textContent = "moved"; });</script>`;

const DELETE = `<title>Orders</title><button id=delete onclick="document.querySelector('p').textContent=confirm('Delete order 1042?')?'deleted':'kept'">Delete</button><p></p>`;

it("sends hover, clicks, keys and a paste to the page while a person drives", { skip: PAGE_SKIP }, async () => {
	await using pages = await site({ "/": FORM });
	await using at = await browsing([[`return await ${TOOLS}.open({ url: "${pages.url}/" })`, "It is open."]]);
	const { browser, look, press, say, spot } = at;
	await say("Open it.", "It is open.");
	await browser.wait(`document.querySelector("[data-browser-pane] img")?.naturalWidth > 0`);
	await press("Take control");
	await browser.wait(`document.querySelector("[data-browser-pane] textarea:enabled")`);

	const { x, y } = await spot("#name");

	const mouse = async (type: string) =>
		browser.call("Input.dispatchMouseEvent", { type, x, y, button: "left", clickCount: 1 });

	await browser.call("Input.dispatchMouseEvent", { type: "mouseMoved", x, y });
	await until(() => look("get", "text", "#heard")["text"] === "moved");
	await mouse("mousePressed");
	await mouse("mouseReleased");
	await browser.call("Input.dispatchKeyEvent", { type: "keyDown", key: "a", code: "KeyA", text: "a" });
	await browser.call("Input.dispatchKeyEvent", { type: "keyUp", key: "a", code: "KeyA" });
	await until(() => look("get", "value", "#name")["value"] === "a");

	const pasteReachesTheField = await browser.evaluate<boolean>(`document.activeElement.dispatchEvent(
		new KeyboardEvent("keydown", { key: "v", code: "KeyV", ctrlKey: true, bubbles: true, cancelable: true }))`);

	assert.equal(pasteReachesTheField, true);
	await browser.call("Input.insertText", { text: "nn, pasted é" });
	await until(() => look("get", "value", "#name")["value"] === "ann, pasted é");

	const picture = async () => browser.evaluate<string>(`document.querySelector("[data-browser-pane] img").src`);

	const turn = async (color: string) => {
		look("eval", `document.body.style.background = "${color}"`);
		await new Promise((resolve) => setTimeout(resolve, 500));
	};

	// A tab in the background gets the picture on its way, and the next ones once it is back.
	await browser.evaluate(`Object.defineProperty(document, "hidden", { configurable: true, value: true })`);
	await turn("red");
	const last = await picture();
	await turn("blue");
	assert.equal(await picture(), last);
	await browser.evaluate(`delete document.hidden; document.dispatchEvent(new Event("visibilitychange"))`);
	await until(async () => (await picture()) !== last);
	assert.deepEqual(browser.errors, []);
});

it(
	"scrolls the page with a finger on a phone, zooms with two and types the keys its keyboard lacks",
	{ skip: PAGE_SKIP },
	async () => {
		await using pages = await site({ "/": FORM });
		await using at = await browsing([[`return await ${TOOLS}.open({ url: "${pages.url}/" })`, "It is open."]], PHONE);
		const { browser, look, press, say } = at;
		await say("Open it.", "It is open.");

		await browser.evaluate(
			`[...document.querySelectorAll("button, [role=tab]")].find((e) => (e.getAttribute("aria-label") ?? e.textContent).startsWith("Browser")).click()`,
		);

		await browser.wait(`document.querySelector("[data-browser-pane] img")?.naturalWidth > 0`);
		await press("Take control");
		await browser.wait(`document.querySelector("[data-browser-pane] textarea:enabled")`);
		const box = await browser.box("[data-browser-pane] [role=application]");
		const x = box.x + box.width / 2;
		await browser.swipe(x, box.y + box.height * 0.7, x, box.y + box.height * 0.3);
		await until(() => Number(look("eval", "scrollY")["result"]) > 0);

		const width = async () => browser.evaluate<number>(`document.querySelector("[data-browser-pane] img").width`);
		const before = await width();

		const fingers = async (type: string, apart: number) =>
			browser.call("Input.dispatchTouchEvent", {
				type,
				touchPoints: apart === 0 ? [] : [-apart, apart].map((dx, id) => ({ x: x + dx, y: box.y + 200, id })),
			});

		await fingers("touchStart", 40);
		await fingers("touchMove", 60);
		await fingers("touchMove", 80);
		await fingers("touchEnd", 0);
		assert.ok((await width()) > before * 1.8);
		await press("Tab");
		await until(() => look("eval", "document.activeElement.id")["result"] === "name");
	},
);

it("shows the dialog that blocks the page and answers it without taking control", { skip: PAGE_SKIP }, async () => {
	await using pages = await site({ "/": DELETE });
	await using at = await browsing([
		[
			`await ${TOOLS}.open({ url: "${pages.url}/" }); return await ${TOOLS}.click({ target: "#delete" })`,
			"The page asks first.",
		],
	]);
	const { browser, look, press, say } = at;
	await say("Delete it.", "The page asks first.");
	await browser.wait(`document.querySelector("[data-browser-dialog]")?.innerText.includes("Delete order 1042?")`);
	await browser.screenshot(join(SHOTS, "browser-dialog.png"));
	await press("Cancel");
	await browser.wait(`document.querySelector("[data-browser-dialog]") === null`);
	assert.equal(look("get", "text", "p")["text"], "kept");
});

it("starts no browser by itself, and says when the browser closed", { skip: PAGE_SKIP }, async () => {
	await using pages = await site({ "/": DELETE });
	await using at = await browsing([
		[`return await ${TOOLS}.open({ url: "${pages.url}/" })`, "It is open."],
		[`return await ${TOOLS}.close({})`, "It is closed."],
	]);
	const { browser, look, openPane, say } = at;
	await openPane();
	await browser.wait(`document.querySelector("[data-browser-empty=none]")?.innerText.includes("No page yet")`);
	await new Promise((resolve) => setTimeout(resolve, 1000));
	assert.equal(look("stream", "status")["connected"], false);
	await say("Open it.", "It is open.");
	await browser.wait(`document.querySelector("[data-browser-pane] img")?.naturalWidth > 0`);
	await say("Close it.", "It is closed.");

	await browser.wait(
		`/The agent closed it at .* The last page was Orders\\./.test(document.querySelector("[data-browser-empty=closed]")?.innerText)`,
	);
});

it("doesn't start a browser again that closed while the pane looked at it", { skip: PAGE_SKIP }, async () => {
	await using at = await browsing([]);
	const { browser, look, openPane } = at;
	await openPane();
	await browser.wait(`document.querySelector("[data-browser-empty=none]")`);

	for (const looked of [0, 100, 200, 300, 400]) {
		look("open", "data:text/html,<title>Shop</title>");
		await new Promise((resolve) => setTimeout(resolve, looked));
		look("close");
		await new Promise((resolve) => setTimeout(resolve, 2500));
		assert.equal(look("stream", "status")["connected"], false);
	}
});

it("says how to install agent-browser when it is missing", { skip: BROWSER_SKIP }, async () => {
	const folder = await mkdtemp(join(tmpdir(), "no-agent-browser-"));
	const shell = join(folder, "shell");
	const before = process.env["SHELL"];
	await writeFile(shell, "#!/bin/sh\nexit 127\n", { mode: 0o755 });
	process.env["SHELL"] = shell;

	try {
		await using at = await browsing([]);
		await at.openPane();

		await at.browser.wait(
			`document.querySelector("[data-browser-empty=missing]")?.innerText.includes("npm i -g agent-browser")`,
		);
	} finally {
		process.env["SHELL"] = before;
		await rm(folder, { recursive: true, force: true });
	}
});
