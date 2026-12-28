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
	SHOTS,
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

let page: OpenedPage | undefined;
let folder: FolderPath | undefined;

/** A session answered by the test model, opened on a page at `viewport`; the page's browser. */
async function openSession(viewport: Viewport): Promise<Browser> {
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

	return opened.browser;
}

afterEach(async () => {
	await page?.close(context);
	if (folder !== undefined) {
		await rm(folder, { recursive: true, force: true });
	}
});

it(
	"notes passages of the answer and of my message, and sends them with the next message",
	{ skip: BROWSER_SKIP },
	async () => {
		const browser = await openSession(DESKTOP);
		await browser.wait(`document.querySelector("[data-annotate-notes]")`);
		await browser.type('[contenteditable="true"]', "Plan the rollout and ship it on Friday.");
		await browser.click('button[aria-label="Send"]');

		await browser.wait(
			`document.querySelector('[data-transcript-answer="final"]')?.textContent.includes("50 teams")`,
		);

		await select('[data-transcript-answer="final"] [data-transcript-markdown]', "50 teams");
		await browser.click('[data-annotate-ask="replace"]');
		await browser.type("[data-annotate-editor] textarea", "10 teams");
		await browser.screenshot(join(SHOTS, "annotate-editor.png"));
		await browser.click("[data-annotate-save]");
		await browser.wait(`!document.querySelector("[data-annotate-editor]")`);

		await select('[data-transcript-user="own"]', "on Friday");
		await browser.click('[data-annotate-ask="question"]');
		await browser.type("[data-annotate-editor] textarea", "Why Friday?");
		await browser.click("[data-annotate-save]");
		await browser.wait(`document.querySelector('[data-annotate-notes="2"]')`);

		assert.deepEqual(await painted(), ["pedroklein-annotate-replace", "pedroklein-annotate-question"]);

		await browser.wait(`document.querySelectorAll("[data-annotate-chip]").length === 2`);

		assert.deepEqual(
			await browser.evaluate<string[]>(
				`[...document.querySelectorAll("[data-annotate-chip] button:first-child")].map((c) => c.innerText.replace(/\\s+/g, " "))`,
			),
			["Replace 10 teams", "Question Why Friday?"],
		);

		assert.equal(
			await browser.evaluate<boolean>(
				`[...document.querySelectorAll('[data-chip-kind="paste"]')].some((c) => c.checkVisibility())`,
			),
			false,
			"Roam's own look of the chips is hidden",
		);

		await browser.screenshot(join(SHOTS, "annotate-notes.png"));

		const box = await browser.evaluate<{ x: number; y: number }>(`(() => {
			const bold = document.querySelector('[data-transcript-answer="final"] strong');
			const range = document.createRange();
			range.selectNodeContents(bold);
			const box = range.getBoundingClientRect();
			return { x: box.left + box.width / 2, y: box.top + box.height / 2 };
		})()`);

		await browser.call("Input.dispatchMouseEvent", {
			type: "mousePressed",
			x: box.x,
			y: box.y,
			button: "left",
			clickCount: 1,
		});

		await browser.call("Input.dispatchMouseEvent", {
			type: "mouseReleased",
			x: box.x,
			y: box.y,
			button: "left",
			clickCount: 1,
		});

		await browser.wait(`document.querySelector("[data-annotate-editor] textarea")?.value === "10 teams"`);
		assert.equal(await browser.text("[data-annotate-editor] q"), "50 teams");
		await browser.escape();
		await browser.wait(`!document.querySelector("[data-annotate-editor]")`);

		await browser.click('[data-annotate-chip="question"] button');
		await browser.wait(`document.querySelector("[data-annotate-editor] textarea")?.value === "Why Friday?"`);
		await browser.escape();
		await browser.wait(`!document.querySelector("[data-annotate-editor]")`);

		await browser.click('button[aria-label="Send"]');
		await browser.wait(`document.querySelectorAll('[data-transcript-user="own"]').length === 2`);

		const sent = await browser.evaluate<string>(
			`[...document.querySelectorAll('[data-transcript-user="own"]')].at(-1).innerText`,
		);

		assert.match(sent, /50 teams[\s\S]*Replace with: 10 teams/);
		assert.match(sent, /on Friday[\s\S]*— me[\s\S]*Question: Why Friday\?/);
		await browser.wait(`document.querySelector('[data-annotate-notes="0"]')`);
		assert.deepEqual(await painted(), []);

		assert.deepEqual(browser.errors, []);
		assert.deepEqual(page?.server.errors, []);
	},
);

it(
	"notes whole blocks in Pinpoint: by click, by j/k and Enter, and while Cmd+Shift is held",
	{ skip: BROWSER_SKIP },
	async () => {
		const browser = await openSession(DESKTOP);
		await browser.wait(`document.querySelector("[data-annotate-notes]")`);
		await browser.type('[contenteditable="true"]', "Plan the rollout.");
		await browser.click('button[aria-label="Send"]');

		await browser.wait(
			`document.querySelector('[data-transcript-answer="final"]')?.textContent.includes("rollout --teams")`,
		);

		await browser.wait(`document.querySelector("[data-transcript-answer-foot]")`);

		await browser.click('[data-annotate-pinpoint="off"]');
		await browser.wait(`document.querySelector('[data-annotate-pinpoint="on"]')`);
		await browser.click('[data-transcript-answer="final"] li:nth-child(2)');
		await browser.wait(`document.querySelector("[data-annotate-editor]")`);
		assert.equal(await browser.text("[data-annotate-editor] q"), "Week two: everyone");
		await browser.click('[data-annotate-kind="remove"]');
		await browser.click("[data-annotate-save]");
		await browser.wait(`!document.querySelector("[data-annotate-editor]")`);

		await browser.wait(`document.querySelector("[data-annotate-target]")`);
		await browser.screenshot(join(SHOTS, "annotate-pinpoint.png"));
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

		await browser.click('button[aria-label="Send"]');
		await browser.wait(`document.querySelectorAll('[data-transcript-user="own"]').length === 2`);

		const sent = await browser.evaluate<string>(
			`[...document.querySelectorAll('[data-transcript-user="own"]')].at(-1).innerText`,
		);

		assert.match(sent, /Week two: everyone[\s\S]*Remove this\./);
		assert.match(sent, /Week one: 10 teams[\s\S]*Comment: Too few\./);
		assert.match(sent, /rollout --teams 10[\s\S]*Question: Why 10\?/);

		assert.deepEqual(browser.errors, []);
		assert.deepEqual(page?.server.errors, []);
	},
);

it(
	"leaves a selection to copy, keeps a note typed when I click away, and says which of the repeated words it is on",
	{ skip: BROWSER_SKIP },
	async () => {
		const browser = await openSession(DESKTOP);
		await browser.wait(`document.querySelector("[data-annotate-notes]")`);
		await browser.type('[contenteditable="true"]', "Plan the rollout.");
		await browser.click('button[aria-label="Send"]');
		await browser.wait(`document.querySelector("[data-transcript-answer-foot]")`);
		await still();

		await drag("daily", "sign-ins");
		await browser.wait(`document.querySelector("[data-annotate-bar]")`);
		await browser.screenshot(join(SHOTS, "annotate-bar.png"));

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
		await browser.screenshot(join(SHOTS, "annotate-editor-keep.png"));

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

		await drag("10", "teams", "li");
		await browser.click('[data-annotate-ask="replace"]');
		await browser.type("[data-annotate-editor] textarea", "5 teams");
		await browser.click("[data-annotate-save]");
		await browser.wait(`document.querySelector('[data-annotate-notes="2"]')`);
		await browser.screenshot(join(SHOTS, "annotate-kept.png"));

		await browser.click('button[aria-label="Send"]');
		await browser.wait(`document.querySelectorAll('[data-transcript-user="own"]').length === 2`);

		const sent = await browser.evaluate<string>(
			`[...document.querySelectorAll('[data-transcript-user="own"]')].at(-1).innerText`,
		);

		assert.match(sent, /Week one: 10 teams\s+Week two[\s\S]*Comment: Merge these\./);
		assert.match(sent, /Week one: \[10 teams\][\s\S]*Replace \[10 teams\] with: 5 teams/);
		assert.doesNotMatch(sent, /Dropped by Escape/);

		assert.deepEqual(browser.errors, []);
		assert.deepEqual(page?.server.errors, []);
	},
);

it("fits the selection bar on a phone, and notes a block with a tap in Pinpoint", { skip: BROWSER_SKIP }, async () => {
	const browser = await openSession(PHONE);
	await browser.wait(`document.querySelector("[data-annotate-notes]")`);
	await browser.type('[contenteditable="true"]', "Plan the rollout.");
	await browser.click('button[aria-label="Send"]');
	await browser.wait(`document.querySelector("[data-transcript-answer-foot]")`);

	await still();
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
	await browser.click('[data-transcript-answer="final"] li:nth-child(1)');
	await browser.wait(`document.querySelector("[data-annotate-editor]")`);
	assert.equal(await browser.text("[data-annotate-editor] q"), "Week one: 10 teams");
	await browser.type("[data-annotate-editor] textarea", "Start with 5.");
	await browser.screenshot(join(SHOTS, "annotate-phone.png"));
	await browser.click("[data-annotate-save]");
	await browser.wait(`document.querySelector('[data-annotate-chip="comment"]')`);

	await browser.click('button[aria-label="Send"]');
	await browser.wait(`document.querySelectorAll('[data-transcript-user="own"]').length === 2`);

	const sent = await browser.evaluate<string>(
		`[...document.querySelectorAll('[data-transcript-user="own"]')].at(-1).innerText`,
	);

	assert.match(sent, /Week one: 10 teams[\s\S]*Comment: Start with 5\./);

	assert.deepEqual(browser.errors, []);
	assert.deepEqual(page?.server.errors, []);
});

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

/** Drags with the mouse from the start of `from` to the end of `to`, each first found in the answer's `within`. */
async function drag(from: string, to: string, within = "[data-transcript-markdown]"): Promise<void> {
	assert.ok(page);
	const { browser } = page;

	const at = await browser.evaluate<{ x1: number; y1: number; x2: number; y2: number }>(`(() => {
		const answer = document.querySelector(${JSON.stringify(`[data-transcript-answer="final"] ${within}`)});
		const box = (words) => {
			const walker = document.createTreeWalker(answer, NodeFilter.SHOW_TEXT);
			for (let node = walker.nextNode(); node; node = walker.nextNode()) {
				const at = node.data.indexOf(words);
				if (at < 0) continue;
				const range = document.createRange();
				range.setStart(node, at);
				range.setEnd(node, at + words.length);
				return range.getBoundingClientRect();
			}
		};
		const a = box(${JSON.stringify(from)}), b = box(${JSON.stringify(to)});
		return { x1: a.left, y1: a.top + a.height / 2, x2: b.right, y2: b.top + b.height / 2 };
	})()`);

	const mouse = async (type: string, x: number, y: number, buttons: number) => {
		await browser.call("Input.dispatchMouseEvent", { type, x, y, button: "left", buttons, clickCount: 1 });
	};

	await mouse("mousePressed", at.x1, at.y1, 1);
	await mouse("mouseMoved", (at.x1 + at.x2) / 2, at.y2, 1);
	await mouse("mouseMoved", at.x2, at.y2, 1);
	await mouse("mouseReleased", at.x2, at.y2, 0);
}

/** Presses `name` on the page, as a key press with the focus outside any field. */
async function key(name: string): Promise<void> {
	assert.ok(page);

	await page.browser.evaluate(
		`document.body.dispatchEvent(new KeyboardEvent("keydown", { key: ${JSON.stringify(name)}, bubbles: true, cancelable: true }))`,
	);
}

/** The names of the highlights the notes are painted with now. */
async function painted(): Promise<string[]> {
	assert.ok(page);

	return await page.browser.evaluate<string[]>(
		`[...CSS.highlights.keys()].filter((name) => name.startsWith("pedroklein-annotate"))`,
	);
}

/** Selects `text` in the first element `selector` names, with the pointer, as a person's drag ends a selection. */
async function select(selector: string, text: string): Promise<void> {
	assert.ok(page);

	const found = await page.browser.evaluate<boolean>(`(() => {
		const element = document.querySelector(${JSON.stringify(selector)});
		const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
		for (let node = walker.nextNode(); node; node = walker.nextNode()) {
			const at = node.data.indexOf(${JSON.stringify(text)});
			if (at < 0) continue;
			const range = document.createRange();
			range.setStart(node, at);
			range.setEnd(node, at + ${String(text.length)});
			node.parentElement.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));
			getSelection().removeAllRanges();
			getSelection().addRange(range);
			node.parentElement.dispatchEvent(new PointerEvent("pointerup", { bubbles: true }));
			return true;
		}
		return false;
	})()`);

	assert.ok(found, `"${text}" in ${selector}`);
}
