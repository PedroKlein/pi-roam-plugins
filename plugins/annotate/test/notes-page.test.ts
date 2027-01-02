// The notes on a real page: a session answered by the test model, a passage of the answer and one of my own message
// noted, highlighted, and sent with the next message.
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, it } from "node:test";
import { fileURLToPath } from "node:url";
import { BACKGROUND_CONTEXT as context, type FolderPath, sessionOf } from "@earendil-works/pi-roam/v1";
import { Project } from "@earendil-works/pi-roam/v1/coding";
import { makeWorkspace, Things } from "@earendil-works/pi-roam/v1/server";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import {
	BROWSER_SKIP,
	type Browser,
	DESKTOP,
	ids,
	type OpenedPage,
	openPage,
	owner,
	PHONE,
	TEST_MODEL_PROVIDER,
	targetPath,
	testModelProvider,
	type Viewport,
} from "@earendil-works/pi-roam/v1/testing";

const ROOT = fileURLToPath(new URL("../", import.meta.url));

const ANSWER = [
	"Roll out to **50 teams** first, then count daily sign-ins.",
	"- Week one: 10 teams\n- Week two: everyone",
	"Never start with more than 10 teams.",
	"```sh\nrollout --teams 10\n```",
].join("\n\n");

const ANSWERED = '[data-transcript-answer="final"] [data-transcript-markdown]';

let page: OpenedPage | undefined;
let folder: FolderPath | undefined;

/** A session opened on a page at `viewport`, where the test model answered `message`; the page's browser. */
async function openSession(viewport: Viewport, message: string): Promise<Browser> {
	const work = ids.folder(await mkdtemp(join(tmpdir(), "annotate-page-")));
	folder = work;
	const opened = await openPage({ plugins: [ROOT, TEST_MODEL_PROVIDER], as: owner, viewport }, context);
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
		{ workspace: home, by: opened.as, script: [ANSWER] },
		context,
	);

	const model = { provider, model: ids.model("faux-1"), thinking: "off" } as const;

	const session = await opened.server.host.root(async (ctx) => {
		const things = await ctx.get(Things, {});

		const made = await makeWorkspace(
			things,
			SessionWorkspace,
			{ workspace: home, name: "Rollout", input: { model }, by },
			ctx,
		);

		return sessionOf(made.workspace);
	}, context);

	await opened.open(targetPath([pi, home, session], { kind: "workspace", workspace: session }));

	const { browser } = opened;
	await browser.wait(`document.querySelector("[data-annotate-notes]")`);
	await browser.type('[contenteditable="true"]', message);
	await browser.click('button[aria-label="Send"]');
	await browser.wait(`document.querySelector("[data-transcript-answer-foot]")`);
	await still();

	return browser;
}

afterEach(async () => {
	await page?.close(context);
	if (folder !== undefined) {
		await rm(folder, { recursive: true, force: true });
	}
});

it("notes what is dragged over in the answer and in my message, and sends it all", { skip: BROWSER_SKIP }, async () => {
	const browser = await openSession(DESKTOP, "Plan the rollout and ship it on Friday.");

	await drag("daily", "sign-ins");
	await browser.wait(`document.querySelector("[data-annotate-bar]")`);

	assert.equal(
		await browser.evaluate<string>(`(() => {
			let copied = "";
			document.addEventListener("copy", () => { copied = getSelection().toString(); }, { once: true });
			document.execCommand("copy");
			return copied;
		})()`),
		"daily sign-ins",
	);

	await drag("Week one", "two");
	await browser.click('[data-annotate-ask="comment"]');
	await browser.type("[data-annotate-editor] textarea", "Merge these.");

	assert.equal(
		await browser.evaluate<boolean>(`(() => {
			const kinds = [...document.querySelectorAll("[data-annotate-kind]")];
			const field = document.querySelector("[data-annotate-editor] textarea").getBoundingClientRect();
			return kinds.every((kind) => kind.getBoundingClientRect().right <= field.right + 1);
		})()`),
		true,
		"the kinds fit in the editor",
	);

	await drag("everyone", "everyone");
	await browser.wait(`document.querySelector('[data-annotate-chip="comment"]')`);
	await browser.wait(`document.querySelector("[data-annotate-bar]")`);
	await browser.click('[data-annotate-ask="question"]');
	await browser.type("[data-annotate-editor] textarea", "Dropped by Escape");
	await browser.escape();
	await browser.wait(`!document.querySelector("[data-annotate-editor]")`);

	await drag("10", "teams", `${ANSWERED} li`);
	await browser.click('[data-annotate-ask="replace"]');
	await browser.type("[data-annotate-editor] textarea", "5 teams");
	await browser.click("[data-annotate-save]");
	await browser.wait(`document.querySelector('[data-annotate-notes="2"]')`);

	await drag("on", "Friday", '[data-transcript-user="own"]');
	await browser.click('[data-annotate-ask="question"]');
	await browser.type("[data-annotate-editor] textarea", "Why Friday?");
	await browser.click("[data-annotate-save]");
	await browser.wait(`document.querySelectorAll("[data-annotate-chip]").length === 3`);

	assert.deepEqual(
		await browser.evaluate<string[]>(
			`[...document.querySelectorAll("[data-annotate-chip] button:first-child")].map((c) => c.innerText.replace(/\\s+/g, " "))`,
		),
		["Comment Merge these.", "Replace 5 teams", "Question Why Friday?"],
	);

	assert.equal(
		await browser.evaluate<boolean>(
			`[...document.querySelectorAll('[data-chip-kind="paste"]')].some((c) => c.checkVisibility())`,
		),
		false,
		"Roam's own look of the chips is hidden",
	);

	assert.deepEqual(await painted(), ["comment", "question", "replace"]);

	const { left, right, middle } = await boxOf("10 teams", `${ANSWERED} li`);
	await mouse("mousePressed", (left + right) / 2, middle, 1);
	await mouse("mouseReleased", (left + right) / 2, middle);
	await browser.wait(`document.querySelector("[data-annotate-editor] textarea")?.value === "5 teams"`);
	await browser.escape();
	await browser.wait(`!document.querySelector("[data-annotate-editor]")`);

	await browser.click('[data-annotate-chip="question"] button');
	await browser.wait(`document.querySelector("[data-annotate-editor] textarea")?.value === "Why Friday?"`);
	await browser.escape();
	await browser.wait(`!document.querySelector("[data-annotate-editor]")`);

	const sent = await send();
	assert.match(sent, /Week one: 10 teams\s+Week two[\s\S]*Comment: Merge these\./);
	assert.match(sent, /Week one: \[10 teams\][\s\S]*Replace \[10 teams\] with: 5 teams/);
	assert.match(sent, /on Friday[\s\S]*— me[\s\S]*Question: Why Friday\?/);
	assert.doesNotMatch(sent, /Dropped by Escape/);
	await browser.wait(`document.querySelector('[data-annotate-notes="0"]')`);
	assert.deepEqual(await painted(), []);

	assert.deepEqual(browser.errors, []);
	assert.deepEqual(page?.server.errors, []);
});

it("notes blocks in Pinpoint: by a tap, by keys, and while Cmd+Shift is held", { skip: BROWSER_SKIP }, async () => {
	const browser = await openSession(PHONE, "Plan the rollout.");
	await drag("daily", "daily");
	await browser.wait(`document.querySelector("[data-annotate-bar]")`);

	assert.equal(
		await browser.evaluate<boolean>(`(() => {
			const bar = document.querySelector("[data-annotate-bar]").getBoundingClientRect();
			return [...document.querySelectorAll("[data-annotate-ask]")].every(
				(ask) => ask.getBoundingClientRect().right <= bar.right && bar.right <= innerWidth,
			);
		})()`),
		true,
		"the bar fits on the screen",
	);

	await browser.escape();
	await browser.wait(`!document.querySelector("[data-annotate-bar]")`);

	await browser.click('[data-annotate-pinpoint="off"]');
	await browser.wait(`document.querySelector('[data-annotate-pinpoint="on"]')`);
	await browser.click('[data-transcript-answer="final"] li:nth-child(2)');
	await browser.wait(`document.querySelector("[data-annotate-editor]")`);
	assert.equal(await browser.text("[data-annotate-editor] q"), "Week two: everyone");
	await browser.click('[data-annotate-kind="remove"]');
	await browser.click("[data-annotate-save]");
	await browser.wait(`!document.querySelector("[data-annotate-editor]")`);

	await browser.wait(`document.querySelector("[data-annotate-target]")`);
	await key("k");
	await key("Enter");
	await browser.wait(`document.querySelector("[data-annotate-editor]")`);
	assert.equal(await browser.text("[data-annotate-editor] q"), "Week one: 10 teams");
	await browser.type("[data-annotate-editor] textarea", "Too few.");
	await browser.click("[data-annotate-save]");
	await browser.wait(`!document.querySelector("[data-annotate-editor]")`);
	await key("Escape");

	await browser.wait(
		`document.querySelector('[data-annotate-pinpoint="off"]') && !document.querySelector("[data-annotate-target]")`,
	);

	await browser.evaluate(`(() => {
		const code = document.querySelector('[data-transcript-answer="final"] pre span');
		code.dispatchEvent(new PointerEvent("pointermove", { bubbles: true }));
		window.dispatchEvent(new KeyboardEvent("keydown", { key: "Meta", metaKey: true }));
		window.dispatchEvent(new KeyboardEvent("keydown", { key: "Shift", metaKey: true, shiftKey: true }));
	})()`);

	await browser.wait(`document.querySelector("[data-annotate-target]")`);

	await browser.evaluate(
		`document.querySelector('[data-transcript-answer="final"] pre span').dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }))`,
	);

	await browser.wait(`document.querySelector("[data-annotate-editor]")`);
	await browser.evaluate(`window.dispatchEvent(new KeyboardEvent("keyup", { key: "Shift", metaKey: true }))`);
	await browser.wait(`!document.querySelector("[data-annotate-target]")`);
	await browser.click('[data-annotate-kind="question"]');
	await browser.type("[data-annotate-editor] textarea", "Why 10?");
	await browser.click("[data-annotate-save]");
	await browser.wait(`document.querySelector('[data-annotate-notes="3"]')`);

	const sent = await send();
	assert.match(sent, /Week two: everyone[\s\S]*Remove this\./);
	assert.match(sent, /Week one: 10 teams[\s\S]*Comment: Too few\./);
	assert.match(sent, /rollout --teams 10[\s\S]*Question: Why 10\?/);

	assert.deepEqual(browser.errors, []);
	assert.deepEqual(page?.server.errors, []);
});

/** Sends the message box; what the sent message reads. */
async function send(): Promise<string> {
	assert.ok(page);
	const { browser } = page;
	await browser.click('button[aria-label="Send"]');
	await browser.wait(`document.querySelectorAll('[data-transcript-user="own"]').length === 2`);

	return browser.evaluate<string>(`[...document.querySelectorAll('[data-transcript-user="own"]')].at(-1).innerText`);
}

/** Waits until the answer stands still: its words fade in, and the transcript scrolls once more as its foot arrives. */
async function still(): Promise<void> {
	assert.ok(page);

	await page.browser.evaluate(`new Promise((done) => {
		let last;
		let since = performance.now();
		const look = () => {
			const answer = document.querySelector('[data-transcript-answer="final"]');
			const now = answer.getBoundingClientRect().top + answer.innerHTML;
			if (now !== last) { last = now; since = performance.now(); }
			if (performance.now() - since > 500) done(true); else requestAnimationFrame(look);
		};
		look();
	})`);
}

/** Where `words` first stand in the page's first `scope`. */
async function boxOf(words: string, scope: string): Promise<{ left: number; right: number; middle: number }> {
	assert.ok(page);

	return page.browser.evaluate(`(() => {
		const walker = document.createTreeWalker(document.querySelector(${JSON.stringify(scope)}), NodeFilter.SHOW_TEXT);
		for (let node = walker.nextNode(); node; node = walker.nextNode()) {
			const at = node.data.indexOf(${JSON.stringify(words)});
			if (at < 0) continue;
			const range = document.createRange();
			range.setStart(node, at);
			range.setEnd(node, at + ${String(words.length)});
			const { left, right, top, height } = range.getBoundingClientRect();
			return { left, right, middle: top + height / 2 };
		}
	})()`);
}

async function mouse(type: string, x: number, y: number, buttons = 0): Promise<void> {
	await page?.browser.call("Input.dispatchMouseEvent", { type, x, y, button: "left", buttons, clickCount: 1 });
}

/** Drags with the mouse from the start of `from` to the end of `to`, each first found in `scope`. */
async function drag(from: string, to: string, scope = ANSWERED): Promise<void> {
	const [start, end] = [await boxOf(from, scope), await boxOf(to, scope)];
	await mouse("mousePressed", start.left, start.middle, 1);
	await mouse("mouseMoved", (start.left + end.right) / 2, end.middle, 1);
	await mouse("mouseMoved", end.right, end.middle, 1);
	await mouse("mouseReleased", end.right, end.middle);
}

/** Presses `name` on the page, as a key press with the focus outside any field. */
async function key(name: string): Promise<void> {
	assert.ok(page);

	await page.browser.evaluate(
		`document.body.dispatchEvent(new KeyboardEvent("keydown", { key: ${JSON.stringify(name)}, bubbles: true, cancelable: true }))`,
	);
}

/** The kinds of the notes painted now. */
async function painted(): Promise<string[]> {
	assert.ok(page);

	return page.browser.evaluate<string[]>(
		`[...CSS.highlights.keys()].flatMap((name) => name.split("pedroklein-annotate-")[1] ?? []).sort()`,
	);
}
