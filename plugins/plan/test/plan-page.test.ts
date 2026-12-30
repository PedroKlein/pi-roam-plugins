// The plan as a person meets it: the line under the message box, the pane beside the chat, the cards the conversation
// keeps, their step in the Inbox, and a plan shared by sessions. Full pages, as these only meet there.
import assert from "node:assert/strict";
import { join } from "node:path";
import { afterEach, beforeEach, it } from "node:test";
import { fileURLToPath } from "node:url";
import {
	BACKGROUND_CONTEXT as context,
	participant,
	type SessionId,
	sessionOf,
	type WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { makeThing, makeWorkspace, Things } from "@earendil-works/pi-roam/v1/server";
import { SessionDefaultsKind, SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import {
	BROWSER_SKIP,
	callAnswer,
	DESKTOP,
	ids,
	type OpenedPage,
	openPage,
	owner,
	PHONE,
	Place,
	person,
	SHOTS,
	TEST_MODEL_PROVIDER,
	TEST_PLACES,
	targetPath,
	testModelProvider,
} from "@earendil-works/pi-roam/v1/testing";
import { type NewStep, PlanKind } from "../contract.ts";

const ROOT = fileURLToPath(new URL("../", import.meta.url));

const TITLE = "Port the page tests to Roam 1.12";

const STEPS: readonly NewStep[] = [
	{ id: "read", title: "Read what changed in Roam’s page tests" },
	{ id: "chips", title: "Port the chip tests", doneWhen: "All 5 chip tests pass on Roam 1.12.0", after: ["read"] },
	{
		id: "editor",
		title: "Port the editor tests",
		doneWhen: "All 9 editor tests pass on Roam 1.12.0, with no test removed",
		after: ["chips"],
	},
	{ id: "skill", title: "Update the skill’s references", after: ["read"] },
	{
		id: "version",
		title: "Check the Roam version on your Mac",
		detail: "Open Settings, then About. If it says 1.11, the ported tests can’t run there until you update.",
		yours: true,
	},
	{ id: "verify", title: "Run npm run verify", after: ["editor"] },
	{ id: "open", title: "Open the pull request", after: ["verify", "version"] },
];

const MADE_CALLS = [
	call("make", { title: TITLE, steps: STEPS }),
	call("step", { step: "read", status: "done", note: "They now run in a real Chromium page" }),
	call("step", { step: "chips", status: "doing" }),
	call("step", { step: "chips", status: "done", note: "5 of 5 pass" }),
	call("step", { step: "editor", status: "doing", note: "6 of 9 ported" }),
].join("\n");

const MADE = script(MADE_CALLS);

let page: OpenedPage | undefined;

beforeEach(async () => {
	if (BROWSER_SKIP === false) {
		page = await openPage(
			{ plugins: [ROOT, TEST_MODEL_PROVIDER, TEST_PLACES], as: owner, viewport: DESKTOP },
			context,
		);
	}
});

afterEach(async () => page?.close(context));

it("follows a plan from its card to its end", { skip: BROWSER_SKIP }, async () => {
	const { browser, server } = await sessionSaying([
		MADE,
		"The chip tests pass.",
		"Thanks.",
		script(
			call("change", {
				why: "The themes tests already run on the new entry.",
				add: [{ id: "helper", title: "Fix the shared click helper" }],
				skip: ["skill"],
			}),
		),
		"I changed the plan.",
		script(
			...["editor", "helper", "verify", "open"].map((step) =>
				call("step", { step, status: "done", note: "It passes" }),
			),
		),
		"All done.",
	]);

	await reads(browser, "[data-plan-line=stopped]", "Stopped at\nPort the editor tests");
	await reads(browser, "[data-plan-card]", `${TITLE}\nNew plan, 7 steps, 1 is yours`);
	await reads(browser, "[data-plan-ask]", "Open Settings, then About.");
	await reads(browser, "[data-plan-moment=done]", "Finished: Read what changed in Roam’s page tests");

	await browser.click("[data-plan-line] button");
	await reads(browser, "[data-plan]", "2 of 7 done");
	await browser.screenshot(join(SHOTS, "plan-pane.png"));

	await browser.click('[data-plan-step="editor"] [aria-expanded]');
	await browser.click('[data-plan-step="editor"] [data-plan-note]');
	await browser.call("Input.insertText", { text: "Keep the old helper for the themes tests" });
	await browser.screenshot(join(SHOTS, "plan-step.png"));
	await browser.click('[data-plan-step="editor"] [data-plan-note-add]');
	await reads(browser, '[data-plan-step="editor"] dl', "You\nKeep the old helper for the themes tests");
	await browser.click('[data-plan-step="editor"] [aria-expanded]');

	await browser.click('[data-plan-step="version"] [data-plan-done]');
	await reads(browser, "[data-plan-answered=true]", "You did: Check the Roam version on your Mac");
	await reads(browser, "[data-plan]", "3 of 7 done");

	await say(browser, "Skip the skill.", "I changed the plan.");
	await reads(browser, "[data-plan-card]", "Added Fix the shared click helper");
	await say(browser, "Finish it.", "All done.");
	await reads(browser, "[data-plan-line=done]", `Done\n${TITLE}\n7 done, 1 skipped`);

	await browser.wait(
		`[...document.querySelectorAll("[data-plan-card]")].some((e) => e.innerText.includes("Finished, 7 done, 1 skipped"))`,
	);

	await browser.screenshot(join(SHOTS, "plan-finished.png"));
	assert.deepEqual(browser.errors, []);
	assert.deepEqual(server.errors, []);
});

it("goes on when I continue a stopped plan", { skip: BROWSER_SKIP }, async () => {
	const { browser, server } = await sessionSaying([MADE, "The chip tests pass.", "Going on."]);
	await browser.click("[data-plan-continue]");
	await browser.wait(`document.body.innerText.includes("Going on.")`);
	assert.ok(await browser.evaluate<boolean>(`document.body.innerText.includes("Continue the plan.")`));
	assert.deepEqual(server.errors, []);
});

it("keeps a finished plan as a template, and starts one from the list", { skip: BROWSER_SKIP }, async () => {
	const { browser, server } = await sessionSaying([
		MADE,
		"The chip tests pass.",
		script(
			...["editor", "skill", "version", "verify", "open"].map((step) =>
				call("step", { step, status: "done", note: "It passes" }),
			),
		),
		"All done.",
		"I follow it.",
	]);

	await say(browser, "Finish it.", "All done.");
	await browser.click("[data-plan-line] button");
	await browser.click("[data-plan-save] button");
	await reads(browser, "[data-plan-save]", "Saved as a template");
	await browser.click("[data-plan-save] a");
	await reads(browser, "[data-plan-templates]", "Review a big change");
	await reads(browser, `[data-plan-template="${TITLE}"]`, "7 steps");
	await browser.click(`[data-plan-template="${TITLE}"] [data-plan-template-use]`);
	await browser.click("[data-plan-template-about]");
	await browser.call("Input.insertText", { text: "Roam 1.13" });
	await browser.click("[data-plan-template-start]");
	await browser.wait(`document.querySelector("[data-plan-templates]") === null`);
	await reads(browser, "body", `Follow the plan template “${TITLE}” for: Roam 1.13`);
	await reads(browser, "body", "I follow it.");

	await browser.click('[contenteditable="true"]');
	await browser.type('[contenteditable="true"]', "/simpl");
	await reads(browser, "[role=option]", "simplify-a-folder");
	await browser.evaluate(`document.querySelector("[role=option]").click()`);
	await reads(browser, '[contenteditable="true"]', "Follow the plan template “Simplify a folder” for:");
	assert.deepEqual(browser.errors, []);
	assert.deepEqual(server.errors, []);
});

it("says in one line where the plan stands", { skip: BROWSER_SKIP }, async () => {
	const { browser, server } = await sessionSaying([
		MADE,
		"The chip tests pass.",
		script("for (let i = 0; i < 150; i++) await tools.pedroklein__plan__plan__read({});"),
		"Still porting.",
		script(call("step", { step: "editor", status: "stuck", note: "Chromium is missing" })),
		"I am stuck.",
		script(...["editor", "skill", "verify"].map((step) => call("step", { step, status: "done", note: "It passes" }))),
		"Over to you.",
	]);

	await browser.colorScheme("dark");
	await browser.click("[data-plan-line] button");
	await browser.type('[contenteditable="true"]', "Go on.");
	await browser.click('button[aria-label="Send"]');
	await reads(browser, "[data-plan-line=now]", "Now\nPort the editor tests\nNext\nUpdate the skill’s references");
	await browser.screenshot(join(SHOTS, "plan-now.png"));
	await browser.wait(`document.body.innerText.includes("Still porting.")`);
	await say(browser, "Go on.", "I am stuck.");
	await reads(browser, "[data-plan-line=stuck]", "Stuck\nPort the editor tests: Chromium is missing");
	await browser.colorScheme("light");
	await browser.screenshot(join(SHOTS, "plan-stuck.png"));
	await say(browser, "It is there now.", "Over to you.");
	await reads(browser, "[data-plan-line=you]", "Your step\nCheck the Roam version on your Mac");
	await browser.screenshot(join(SHOTS, "plan-you.png"));
	assert.deepEqual(browser.errors, []);
	assert.deepEqual(server.errors, []);
});

it("shows which subagent has a step", { skip: BROWSER_SKIP }, async () => {
	const spawn = `await tools.pi__subagents__tools__spawn(${JSON.stringify({ name: "docs", task: "Take the skill step.", wait: true })});`;

	// Every conversation gets the same answers: the one that finds a plan is the subagent.
	const { browser, server } = await sessionSaying([
		script(
			'const plans = await tools.pi__things__workspace__things({ kind: "pedroklein__plan__plan" });',
			"if (plans.length === 0) {",
			MADE_CALLS,
			spawn,
			"} else {",
			call("step", { step: "skill", status: "doing" }),
			"}",
		),
		"The chip tests pass.",
	]);

	await browser.click("[data-plan-line] button");
	await reads(browser, '[data-plan-step="skill"]', "docs");
	await browser.screenshot(join(SHOTS, "plan-subagent.png"));
	await press(browser, "e.closest('[data-plan-step=skill]') && e.innerText.trim().startsWith('docs')");
	await browser.wait(`document.body.innerText.includes("Take the skill step.")`);
	assert.deepEqual(browser.errors, []);
	assert.deepEqual(server.errors, []);
});

it("shows a script's subagents, and sends its work back", { skip: BROWSER_SKIP }, async () => {
	const steps = [
		{ id: "port", title: "Port the tests" },
		{ id: "look", title: "Look over the tests", after: ["port"], review: true },
		{ id: "open", title: "Open the pull request", after: ["look"] },
	];

	// The subagents get the same answers: only the main agent may use `run`, so only it makes the plan.
	const { browser, server } = await sessionSaying([
		script(`try { tools.pedroklein__plan__plan__run; } catch { return; } ${call("make", { title: TITLE, steps })}`),
		"The chip tests pass.",
		script(
			`await Promise.all(["chips", "editor"].map((part) =>
				tools.pedroklein__plan__plan__run({ step: "port", part, task: "Port " + part })));`,
			'const said = await tools.pedroklein__plan__plan__wait({ step: "look", show: "Both files are ported." });',
			'await tools.pedroklein__plan__plan__run({ step: "port", part: "your note", task: said.said });',
			call("wait", { step: "look", show: "The old helper is back." }),
		),
		"The tests are ported.",
	]);

	await browser.type('[contenteditable="true"]', "Go on.");
	await browser.click('button[aria-label="Send"]');
	await browser.click("[data-plan-line] button");
	await reads(browser, "[data-plan-review]", "Both files are ported.");
	await reads(browser, "[data-plan-review]", "If you go on: Open the pull request");
	await reads(browser, '[data-plan-step="port"]', "2 of 2 done");
	await browser.click("[data-plan-change]");
	await browser.call("Input.insertText", { text: "Keep the old helper" });
	await browser.click("[data-plan-back]");
	await reads(browser, "[data-plan-review]", "The old helper is back.");
	await press(browser, "e.matches('[data-plan-script]')");
	await reads(browser, "[data-plan-script-view]", 'part: "your note"');
	await press(browser, "e.closest('[data-plan-script-view]')");
	await press(browser, "e.matches('[data-plan-go]')");
	await reads(browser, "body", "The tests are ported.");
	assert.deepEqual(browser.errors, []);
	assert.deepEqual(server.errors, []);
});

it("asks for my step in the Inbox", { skip: BROWSER_SKIP }, async () => {
	const { browser, server } = await sessionSaying([MADE, "The chip tests pass.", "Thanks."]);
	await press(browser, "/^inbox/i.test(e.getAttribute('aria-label') ?? '')");
	await browser.wait(`document.body.innerText.includes("Waiting for me")`);
	await press(browser, "e.textContent.includes('Check the Roam version')");
	await browser.click("[data-plan-said]");
	await browser.call("Input.insertText", { text: "1.12.0" });
	await browser.screenshot(join(SHOTS, "plan-inbox.png"));
	await browser.click("[data-plan-did]");
	await browser.wait(`!document.querySelector("[data-plan-ask]")`);
	assert.deepEqual(browser.errors, []);
	assert.deepEqual(server.errors, []);
});

it("gives a step to someone, and closes it for them", { skip: BROWSER_SKIP }, async () => {
	const { browser, server } = await sessionSaying(
		[
			script(
				call("make", {
					title: TITLE,
					steps: [
						{ id: "release", title: "Release it", who: "Ben" },
						{ id: "tests", title: "Write the tests" },
					],
				}),
			),
			"The chip tests pass.",
		],
		"Ben",
	);

	await browser.click("[data-plan-line] button");
	await reads(browser, "[data-plan]", "Ben’s step\nRelease it\nWaiting for Ben");
	await browser.click("[data-plan-add]");
	await browser.click("[data-plan-title]");
	await browser.call("Input.insertText", { text: "Tell the users" });
	await browser.click("[data-plan-who]");
	await browser.click('[data-plan-doer="Ben"]');
	await browser.click('form button[type="submit"]');
	await reads(browser, "[data-plan]", "Ben’s step\nRelease it\nWaiting for Ben\nTell the users\nWaiting for Ben");

	await browser.click('[data-plan-step="release"] [aria-expanded]');
	await press(browser, `e.getAttribute("aria-label") === "Menu of Release it"`);
	await browser.wait(`document.querySelector('[role="menuitem"]')`);
	await browser.evaluate(`document.querySelector('[role="menuitem"]').click()`);
	await reads(browser, "[data-plan]", "1 of 3 done");
	assert.deepEqual(browser.errors, []);
	assert.deepEqual(server.errors, []);
});

it("fits a phone", { skip: BROWSER_SKIP }, async () => {
	const { browser } = await sessionSaying([MADE, "The chip tests pass."]);
	await browser.size(PHONE);
	await browser.colorScheme("dark");
	await reads(browser, "[data-plan-line]", "Port the editor tests");
	await browser.screenshot(join(SHOTS, "plan-phone.png"));
	await browser.click("[data-plan-line] button");
	await reads(browser, "[data-plan]", "2 of 7 done");
	await browser.screenshot(join(SHOTS, "plan-phone-pane.png"));

	assert.equal(await browser.evaluate<boolean>("document.documentElement.scrollWidth > innerWidth"), false);
});

it("shares a plan between the sessions of a place", { skip: BROWSER_SKIP }, async () => {
	const steps = [
		{ id: "npm", title: "Can plugins install from npm?" },
		{ id: "sign", title: "Who signs a release?" },
		{ id: "docs", title: "Where do the docs live?", after: ["npm"] },
	];

	const { opened, home, path } = await placeWith([
		script(
			`const plan = (await tools.pi__things__workspace__things({ kind: "pedroklein__plan__plan" })).at(-1).thing; ` +
				call("step", { step: "npm", status: "doing" }).replace("{", "{ plan, "),
			call("make", {
				title: "Check npm installs",
				steps: [
					{ id: "try", title: "Try it" },
					{ id: "tell", title: "Say what happened" },
				],
			}),
			call("step", { step: "try", status: "done" }),
		),
		"I'm on it.",
	]);

	const { browser, server } = opened;

	const shared = await server.host.root(async (ctx) => {
		const by = { kind: "person", person: opened.as.person } as const;
		const at = { workspace: home, name: "Decide how plugins reach people", input: { steps }, by };

		return (await makeThing(await ctx.get(Things, {}), PlanKind, at, ctx)).thing;
	}, context);

	await opened.open(targetPath(path, { kind: "thing", workspace: home, thing: shared }));
	await reads(browser, "[data-plan]", "0 of 3 done");
	await browser.click('[data-plan-start="npm"]');
	await browser.wait(`document.body.innerText.includes("I'm on it.")`);
	await browser.screenshot(join(SHOTS, "plan-started.png"));
	await opened.open(targetPath(path, { kind: "thing", workspace: home, thing: shared }));
	await reads(browser, '[data-plan-step="npm"]', "1 of 2");
	await browser.screenshot(join(SHOTS, "plan-shared.png"));
	assert.deepEqual(browser.errors, []);
	assert.deepEqual(server.errors, []);
});

function call(tool: string, args: object): string {
	return `await tools.pedroklein__plan__plan__${tool}(${JSON.stringify(args)});`;
}

function script(...calls: readonly string[]): string {
	return callAnswer("codemode", { code: calls.join("\n") });
}

/** The page on a place whose new sessions have an agent that says `answers`. */
async function placeWith(
	answers: readonly string[],
): Promise<{ opened: OpenedPage; home: WorkspaceId; path: WorkspaceId[] }> {
	assert.ok(page);
	const opened = page;
	const by = { kind: "person", person: opened.as.person } as const;

	const { pi, home } = await opened.server.host.root(async (ctx) => {
		const things = await ctx.get(Things, {});
		const root = await things.pi({}, ctx);
		const made = await makeWorkspace(things, Place, { workspace: root, name: "My setup", input: {}, by }, ctx);

		return { pi: root, home: made.workspace };
	}, context);

	const provider = await testModelProvider(
		opened.server,
		{ workspace: home, by: opened.as, script: answers },
		context,
	);

	const model = { provider, model: ids.model("faux-1"), thinking: "off" } as const;

	await opened.server.host.root(async (ctx) => {
		const defaults = { model, location: null, shared: true, opensWith: null };
		const at = { workspace: home, name: "Session defaults", input: { defaults }, by };
		await makeThing(await ctx.get(Things, {}), SessionDefaultsKind, at, ctx);
	}, context);

	return { opened, home, path: [pi, home] };
}

/** The page on a session that was asked to port the tests and said its first two `answers`; `other` may join it. */
async function sessionSaying(answers: readonly string[], other?: string): Promise<OpenedPage> {
	const { opened, home, path } = await placeWith(answers);

	if (other !== undefined) {
		await person(opened.server, { name: other, in: [home], role: participant }, context);
	}

	const session: SessionId = await opened.server.host.root(async (ctx) => {
		const by = { kind: "person", person: opened.as.person } as const;
		const at = { workspace: home, name: "Port page tests", input: {}, by };

		return sessionOf((await makeWorkspace(await ctx.get(Things, {}), SessionWorkspace, at, ctx)).workspace);
	}, context);

	await opened.open(targetPath([...path, session], { kind: "workspace", workspace: session }));
	await say(opened.browser, "Port the page tests to Roam 1.12, they fail since the update", "The chip tests pass.");
	await opened.browser.wait(`document.querySelector("[data-plan-line=stopped]")`);

	return opened;
}

type Browser = OpenedPage["browser"];

async function say(browser: Browser, text: string, answer: string): Promise<void> {
	await browser.type('[contenteditable="true"]', text);
	await browser.click('button[aria-label="Send"]');
	await browser.wait(`document.body.innerText.includes(${JSON.stringify(answer)})`);
}

/** Waits until an element of `selector` reads `text`. */
async function reads(browser: Browser, selector: string, text: string): Promise<void> {
	await browser.wait(
		`[...document.querySelectorAll(${JSON.stringify(selector)})].some((e) => e.innerText.replace(/\\n+/g, "\\n").includes(${JSON.stringify(text)}))`,
	);
}

async function press(browser: Browser, which: string): Promise<void> {
	await browser.wait(`[...document.querySelectorAll("a, button")].some((e) => ${which})`);
	await browser.evaluate(`[...document.querySelectorAll("a, button")].find((e) => ${which}).click()`);
}
