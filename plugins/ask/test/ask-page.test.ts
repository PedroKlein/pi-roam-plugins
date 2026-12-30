// The form on a real page, as a person meets it in a session: several questions in one form, an explanation asked for
// in private, the answers sent and shown; and a form of one question left to the agent. A full page, as the form, the
// answers' card and the transcript only meet there.
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, it } from "node:test";
import { fileURLToPath } from "node:url";
import { BACKGROUND_CONTEXT as context, type FolderPath, participant, sessionOf } from "@earendil-works/pi-roam/v1";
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
	PHONE,
	person,
	SHOTS,
	TEST_MODEL_PROVIDER,
	targetPath,
	testModelProvider,
} from "@earendil-works/pi-roam/v1/testing";

const ROOT = fileURLToPath(new URL("../", import.meta.url));

const STORE = {
	label: "Store",
	prompt: "Where should login sessions live?",
	type: "single",
	context: "Sign-in needs a place to keep who is logged in. Traffic is about 40 requests a second.",
	options: [
		{
			label: "Postgres",
			description: "One more table in the database you already run. Slower than Redis, but far from its limit here.",
			recommended: true,
		},
		{ label: "Redis", description: "Fastest, and one more service to run, back up and pay for." },
		{ label: "Signed cookies", description: "Nothing to store, but a session can't be ended from the server." },
	],
};

const CHECKS = {
	label: "Checks",
	prompt: "Which checks should run on every pull request?",
	type: "multi",
	options: [
		{ label: "Lint and types", description: "About 40 seconds.", recommended: true },
		{ label: "Browser tests", description: "Catches broken pages, adds about 6 minutes." },
	],
};

// The test model answers by how many answers a request holds: its first one here is also what Explain gets.
const EXPLANATION =
	"Redis keeps data in memory. It is very fast, but it is a second system to run. Your traffic is small, so the " +
	"speed would hardly show.";

const NAME = { label: "Name", prompt: "What should the sign-in page be called?", type: "text" };

const FOLDERS = {
	label: "Folders",
	prompt: "How should the code be organised?",
	type: "single",
	options: [
		{
			label: "By feature",
			picture: {
				files: [
					{ path: "shop/checkout/", change: "new", note: "Everything about paying" },
					{ path: "shop/checkout/prices.ts", change: "moved" },
					{ path: "shop/server.ts" },
				],
			},
		},
		{ label: "By layer", picture: { files: [{ path: "shop/logic/prices.ts", change: "moved" }] } },
		{ label: "As it is", picture: { files: [{ path: "shop/prices.ts" }] } },
		{ label: "Later" },
	],
};

const SCREEN = {
	label: "Screen",
	prompt: "What should the app open on?",
	type: "multi",
	options: [
		{
			label: "Sessions",
			picture: {
				wireframe: {
					rows: ["bar bar", "side list"],
					parts: { bar: "Team", side: "Projects\nBilling", list: "[New]" },
				},
			},
		},
		{ label: "Flow", picture: { diagram: "flowchart LR\n  A[Browser] --> B[Server]" } },
	],
};

/** What a form may gain when the tab beside it takes some of its width: words wrap and an option's note opens. */
const NARROWER = 150;

let page: OpenedPage | undefined;
let folder: FolderPath | undefined;

beforeEach(async () => {
	if (BROWSER_SKIP !== false) {
		return;
	}

	folder = ids.folder(await mkdtemp(join(tmpdir(), "ask-page-")));
	page = await openPage({ plugins: [ROOT, TEST_MODEL_PROVIDER], as: owner, viewport: DESKTOP }, context);
});

afterEach(async () => {
	await page?.close(context);

	if (folder !== undefined) {
		await rm(folder, { recursive: true, force: true });
	}
});

it("answers several questions, explained in private first", { skip: BROWSER_SKIP }, async () => {
	const { browser, server } = await sessionAsking({
		questions: [STORE, CHECKS, NAME],
		meanwhile: "I write the tests",
	});

	await browser.wait(`document.querySelector("[data-ask-form]")?.innerText.includes("I write the tests")`);

	assert.equal(
		await browser.evaluate<string>(`getComputedStyle(document.querySelector('[data-ask-form]')).userSelect`),
		"text",
	);

	await browser.screenshot(join(SHOTS, "ask-form.png"));

	await press(browser, '[data-ask-option="Postgres"] [role="radio"]');
	await write(browser, '[data-ask-option-note="Postgres"]', "Same database as users");

	const formHeight = `document.querySelector("[data-ask-form]").getBoundingClientRect().height`;
	const before = await browser.evaluate<number>(formHeight);
	await press(browser, '[data-ask-explain="Redis"]');
	await explained(browser, 1);
	assert.equal(await browser.evaluate(`document.querySelector("[data-ask-form] [data-ask-explanation]")`), null);
	await press(browser, '[data-ask-suggestion="When would I regret it?"]');
	await explained(browser, 2);
	await browser.screenshot(join(SHOTS, "ask-explain.png"));

	await press(browser, '[data-ask-explain=""]');
	await explained(browser, 1);
	await press(browser, '[data-ask-suggestion="Compare the options"]');
	await explained(browser, 2);
	await browser.screenshot(join(SHOTS, "ask-explain-question.png"));

	await press(browser, '[data-ask-explain-tab="Redis"]');
	await explained(browser, 2);
	await press(browser, '[data-ask-pick="Redis"]');
	await browser.wait(`document.querySelector('[data-ask-form] [data-ask-option="Redis"][data-picked="true"]')`);
	await press(browser, '[data-ask-option="Postgres"] [role="radio"]');
	await write(browser, '[data-ask-option-note="Postgres"]', "Same database as users");
	assert.ok((await browser.evaluate<number>(formHeight)) <= before + NARROWER);

	await press(browser, "[data-ask-next]");
	await browser.wait(`document.querySelector("[data-ask-explain-now]")`);
	await explained(browser, 0);
	await press(browser, "[data-ask-explain-now]");
	await explained(browser, 1);
	await press(browser, '[data-ask-option="Lint and types"] [role="checkbox"]');
	await press(browser, '[data-ask-option="Browser tests"] [role="checkbox"]');
	await write(browser, "[data-ask-custom]", "A smoke test after deploy");
	await browser.screenshot(join(SHOTS, "ask-multi.png"));
	await press(browser, "[data-ask-next]");
	await browser.wait(`document.querySelector("[data-ask-form]").innerText.includes("1 not answered")`);
	await browser.screenshot(join(SHOTS, "ask-last.png"));
	await press(browser, "[data-ask-send]");

	await browser.wait(`document.querySelector('[data-ask-answers="resolved"]')`);

	assert.equal(
		await browser.evaluate<string>(`getComputedStyle(document.querySelector('[data-ask-answers]')).userSelect`),
		"text",
	);

	assert.equal(
		await browser.evaluate<string>(`document.querySelector("[data-ask-answers]").innerText.replace(/\\n+/g, "\\n")`),
		[
			"You answered",
			"Store",
			"Postgres",
			"Same database as users",
			"Checks",
			"Lint and types, Browser tests, A smoke test after deploy",
			"Name",
			"Skipped",
		].join("\n"),
	);

	await browser.wait(`!document.querySelector("[data-ask-form]")`);
	await browser.wait(`document.body.innerText.includes("Thanks, going on.")`);

	assert.equal(
		await browser.evaluate(`document.querySelector("[data-transcript-scroller]").innerText.includes("regret")`),
		false,
	);

	await browser.screenshot(join(SHOTS, "ask-answered.png"));
	assert.deepEqual(browser.errors, []);
	assert.deepEqual(server.errors, []);
});

it("shows who voted for what, and lets me change my vote", { skip: BROWSER_SKIP }, async () => {
	const { browser, server } = await sessionAsking({ questions: [STORE], decide: "everyone" });

	const picked = (option: string, by: string) =>
		`document.querySelector('[data-ask-voted] [data-ask-option="${option}"][data-picked="true"]')?.innerText.includes("${by}")`;

	await browser.wait(`document.querySelector("[data-ask-vote]")?.innerText.includes("0 of 2 answered")`);
	await press(browser, '[data-ask-option="Redis"] [role="radio"]');
	await press(browser, "[data-ask-send]");
	await browser.wait(picked("Redis", "You"));
	await press(browser, "[data-ask-change]");
	await press(browser, '[data-ask-option="Postgres"] [role="radio"]');
	await press(browser, "[data-ask-send]");
	await browser.wait(picked("Postgres", "You"));
	await browser.wait(`document.querySelector("[data-ask-vote]").innerText.includes("1 of 2 answered")`);
	await browser.screenshot(join(SHOTS, "ask-voted.png"));
	assert.deepEqual(browser.errors, []);
	assert.deepEqual(server.errors, []);
});

it("leads back to questions that scrolled out of sight", { skip: BROWSER_SKIP }, async () => {
	const { browser, server } = await sessionAsking(
		{ questions: [STORE, CHECKS] },
		Array.from({ length: 40 }, (_, line) => `Step ${String(line)} is done.`).join("\n\n"),
	);

	await browser.wait(`document.querySelector("[data-ask-waiting]")?.innerText.includes("2 questions are waiting")`);
	await browser.screenshot(join(SHOTS, "ask-waiting.png"));
	await press(browser, "[data-ask-waiting]");
	await browser.wait(`!document.querySelector("[data-ask-waiting]")`);
	await press(browser, '[data-ask-option="Redis"] [role="radio"]');
	await browser.wait(`document.querySelector('[data-ask-option="Redis"] [aria-checked="true"]')`);
	assert.deepEqual(browser.errors, []);
	assert.deepEqual(server.errors, []);
});

it("explains over the form on a phone", { skip: BROWSER_SKIP }, async () => {
	const { browser, server } = await sessionAsking({ questions: [STORE, CHECKS] });
	await browser.size(PHONE);
	await browser.colorScheme("dark");
	await press(browser, '[data-ask-option="Redis"] [role="radio"]');
	await browser.screenshot(join(SHOTS, "ask-phone.png"));
	await press(browser, '[data-ask-explain="Redis"]');
	await browser.wait(`document.querySelector('[role="dialog"] [data-ask-explained]')`);
	await explained(browser, 1);
	await browser.screenshot(join(SHOTS, "ask-phone-explain.png"));
	await browser.evaluate(`history.back()`);
	await browser.wait(`!document.querySelector("[data-ask-explained]")`);
	await browser.wait(`document.querySelector('[data-ask-option="Redis"] [aria-checked="true"]')`);
	assert.deepEqual(browser.errors, []);
	assert.deepEqual(server.errors, []);
});

it("shows the pictures of options beside the chat, in step with the form", { skip: BROWSER_SKIP }, async () => {
	const { browser, server } = await sessionAsking({ questions: [FOLDERS, SCREEN] });
	const shown = `document.querySelector("[data-ask-pictures]")?.innerText`;

	const picked = (label: string) =>
		`document.querySelector('[data-ask-form] [data-ask-option="${label}"][data-picked="true"]')`;

	await browser.wait(`document.querySelector("[data-ask-form]")`);
	assert.equal(await browser.evaluate(`document.querySelector('[data-ask-details="Later"]')`), null);

	await press(browser, '[data-ask-details="By feature"]');
	await browser.wait(`${shown}?.includes("Everything about paying") && ${shown}.includes("server.ts")`);
	assert.equal(await browser.evaluate(`document.querySelector('[role="dialog"] [data-ask-pictures]')`), null);
	await press(browser, "[data-ask-only-changes]");
	await browser.wait(`${shown}.includes("prices.ts") && !${shown}.includes("server.ts")`);
	await press(browser, '[data-ask-show="2"]');
	await browser.wait(`document.querySelector('[data-ask-pictures="As it is"]') && ${shown}.includes("prices.ts")`);
	await press(browser, '[data-ask-show="0"]');
	await press(browser, '[data-ask-pick="By feature"]');
	await browser.wait(picked("By feature"));
	await press(browser, '[data-ask-option="By layer"] [role="radio"]');
	await browser.wait(`document.querySelector('[data-ask-pictures="By layer"]')`);
	await press(browser, "[data-ask-show-explain]");
	await browser.wait(`document.querySelector('[data-ask-explained="By layer"]')`);
	await explained(browser, 1);

	await press(browser, "[data-ask-next]");
	await browser.wait(`document.querySelector('[data-ask-pictures="Sessions"] [data-ask-picture="wireframe"]')`);
	await press(browser, '[data-ask-show="all"]');
	await browser.wait(`document.querySelector('[data-ask-picture="diagram"] svg')?.textContent.includes("Browser")`);
	await press(browser, '[data-ask-pick="Sessions"]');
	await press(browser, '[data-ask-pick="Flow"]');
	await press(browser, '[data-ask-pick="Sessions"]');
	await browser.wait(`${picked("Flow")} && !${picked("Sessions")}`);

	await press(browser, "[data-ask-send]");
	await browser.wait(`document.querySelector('[data-ask-answers="resolved"]')?.innerText.includes("By layer")`);
	await browser.wait(`document.querySelector("[data-ask-pictures]") && !document.querySelector("[data-ask-pick]")`);
	assert.deepEqual(browser.errors, []);
	assert.deepEqual(server.errors, []);
});

it("sends a line about an option to the chat", { skip: BROWSER_SKIP }, async () => {
	const files = Array.from({ length: 80 }, (_, index) => ({ path: `shop/page-${String(index)}.ts` }));
	const options = [{ label: "By layer", picture: { files } }];
	const { browser, server } = await sessionAsking({ questions: [{ ...FOLDERS, options }] });
	await press(browser, '[data-ask-details="By layer"]');

	const isInSight = `(() => {
		const { top, bottom } = document.querySelector("[data-ask-line]").getBoundingClientRect();
		return top > 0 && bottom < innerHeight;
	})()`;

	await browser.wait(`document.querySelector("[data-ask-pictures]")?.innerText.includes("page-79.ts")`);
	assert.equal(await browser.evaluate(isInSight), true);
	await write(browser, "[data-ask-line]", "Keep the tests apart");
	await press(browser, "[data-ask-line-send]");

	await browser.wait(
		`document.body.innerText.includes('About "By layer" (How should the code be organised?): Keep the tests apart')`,
	);

	await browser.wait(`document.querySelector("[data-ask-line]").value === ""`);
	assert.deepEqual(browser.errors, []);
	assert.deepEqual(server.errors, []);
});

it("shows votes in the details once I voted, and takes a changed one there", { skip: BROWSER_SKIP }, async () => {
	const { browser, server } = await sessionAsking({ questions: [FOLDERS], decide: "everyone" });
	await press(browser, '[data-ask-details="By feature"]');
	await press(browser, '[data-ask-pick="By feature"]');
	await press(browser, "[data-ask-send]");
	await browser.wait(`document.querySelector("[data-ask-pictures]")?.innerText.includes("Votes: You")`);
	await browser.wait(`!document.querySelector("[data-ask-pick]")`);
	await press(browser, '[data-ask-voted] [data-ask-details="By layer"]');
	await press(browser, "[data-ask-change]");
	await press(browser, '[data-ask-pick="By layer"]');
	await press(browser, "[data-ask-send]");
	await browser.wait(`document.querySelector('[data-ask-pictures="By layer"]')?.innerText.includes("Votes: You")`);
	assert.deepEqual(browser.errors, []);
	assert.deepEqual(server.errors, []);
});

it("shows the pictures over the form on a phone", { skip: BROWSER_SKIP }, async () => {
	const { browser, server } = await sessionAsking({ questions: [FOLDERS] });
	await browser.size(PHONE);
	await press(browser, '[data-ask-details="By feature"]');
	await browser.wait(`document.querySelector('[role="dialog"] [data-ask-pictures]')`);
	await press(browser, '[data-ask-show="1"]');
	await press(browser, '[data-ask-pick="By layer"]');
	await browser.evaluate(`history.back()`);
	await browser.wait(`!document.querySelector("[data-ask-pictures]")`);
	await browser.wait(`document.querySelector('[data-ask-option="By layer"] [aria-checked="true"]')`);
	assert.deepEqual(browser.errors, []);
	assert.deepEqual(server.errors, []);
});

it("leaves one question to the agent", { skip: BROWSER_SKIP }, async () => {
	const { browser, server } = await sessionAsking({ questions: [STORE] });
	await browser.wait(`document.querySelector("[data-ask-send]")?.disabled === true`);
	await browser.screenshot(join(SHOTS, "ask-single.png"));
	await press(browser, "[data-ask-decide]");
	await browser.wait(`document.querySelector('[data-ask-answers="declined"]')`);
	assert.deepEqual(browser.errors, []);
	assert.deepEqual(server.errors, []);
});

it("keeps a half-filled form when I go on in the Inbox", { skip: BROWSER_SKIP }, async () => {
	const { browser, server } = await sessionAsking({ questions: [STORE, FOLDERS] });
	await press(browser, '[data-ask-option="Redis"] [role="radio"]');
	await browser.wait(`document.querySelector('[data-ask-option="Redis"] [aria-checked="true"]')`);

	await browser.evaluate(
		`[...document.querySelectorAll("a, button")].find((e) => /^inbox/i.test(e.getAttribute("aria-label") ?? "")).click()`,
	);

	await browser.wait(
		`!document.querySelector("[data-ask-form]") && document.body.innerText.includes("Waiting for me")`,
	);

	await browser.evaluate(
		`[...document.querySelectorAll("a, button")].find((e) => e.textContent.includes("Store, Folders")).click()`,
	);

	await browser.wait(`document.querySelector("[data-ask-form]")`);
	await browser.wait(`document.querySelector('[data-ask-option="Redis"] [aria-checked="true"]')`);
	await browser.screenshot(join(SHOTS, "ask-inbox.png"));
	await press(browser, "[data-ask-next]");
	await press(browser, '[data-ask-details="By feature"]');
	await browser.wait(`document.querySelector('[role="dialog"] [data-ask-pictures]')`);
	await press(browser, '[data-ask-pick="By feature"]');
	await browser.screenshot(join(SHOTS, "ask-inbox-details.png"));
	await press(browser, '[role="dialog"]:has([data-ask-pictures]) button[aria-label="Close"]');
	await browser.wait(`document.querySelector('[data-ask-option="By feature"] [aria-checked="true"]')`);
	assert.deepEqual(browser.errors, []);
	assert.deepEqual(server.errors, []);
});

/** The page on a session whose agent asked with `args` and then went on, telling of its `work`. */
async function sessionAsking(args: object, work = ""): Promise<OpenedPage> {
	assert.ok(page !== undefined && folder !== undefined);
	const opened = page;
	const at = folder;
	const by = { kind: "person", person: opened.as.person } as const;

	const { pi, home } = await opened.server.host.root(async (ctx) => {
		const things = await ctx.get(Things, {});
		const root = await things.pi({}, ctx);

		const made = await makeWorkspace(
			things,
			Project,
			{ workspace: root, name: "Home", input: { folder: at }, by },
			ctx,
		);

		return { pi: root, home: made.workspace };
	}, context);

	if ("decide" in args) {
		await person(opened.server, { name: "Ana", in: [home], role: participant }, context);
	}

	const provider = await testModelProvider(
		opened.server,
		{
			workspace: home,
			by: opened.as,
			script: [
				EXPLANATION,
				callAnswer("codemode", {
					code: `return await tools.pedroklein__ask__tools__ask(${JSON.stringify(args)});`,
				}),
				`${work}\n\nI asked you about the sign-in. Meanwhile I'm writing its tests.`,
				"Thanks, going on.",
			],
		},
		context,
	);

	const session = await opened.server.host.root(async (ctx) => {
		const things = await ctx.get(Things, {});
		const input = { model: { provider, model: ids.model("faux-1"), thinking: "off" } } as const;
		const made = await makeWorkspace(things, SessionWorkspace, { workspace: home, name: "Sign-in", input, by }, ctx);

		return sessionOf(made.workspace);
	}, context);

	await opened.open(targetPath([pi, home, session], { kind: "workspace", workspace: session }));
	await say(opened, "What is Redis, in short?", EXPLANATION);
	await say(opened, "Add a sign-in page.", "I asked you about the sign-in. Meanwhile I'm writing its tests.");

	return opened;
}

/** Waits until the open explanation holds `turns` answers. */
async function explained(browser: OpenedPage["browser"], turns: number): Promise<void> {
	await browser.wait(
		`[...document.querySelectorAll("[data-ask-explanation]")].filter((e) => e.textContent === ${JSON.stringify(EXPLANATION)}).length === ${String(turns)}`,
	);
}

/** Sends `text` and waits for the agent's `answer`, its time below it: that row comes last and moves the page. */
async function say({ browser }: OpenedPage, text: string, answer: string): Promise<void> {
	await browser.type('[contenteditable="true"]', text);
	await browser.click('button[aria-label="Send"]');

	await browser.wait(
		`/^\\s*\\d\\d:\\d\\d/.test(document.body.innerText.split(${JSON.stringify(answer)}).at(-1).slice(0, 20))`,
	);
}

/** Clicks `selector` once it stands still: the transcript scrolls after each change of a form's height. */
async function press(browser: OpenedPage["browser"], selector: string): Promise<void> {
	await browser.evaluate(`(async () => {
		const top = () => document.querySelector(${JSON.stringify(selector)})?.getBoundingClientRect().top;
		for (let still = 0, before = top(); still < 20; before = top()) {
			await new Promise(requestAnimationFrame);
			still = before !== undefined && before === top() ? still + 1 : 0;
		}
	})()`);

	await browser.click(selector);
}

async function write(browser: OpenedPage["browser"], selector: string, text: string): Promise<void> {
	await press(browser, selector);
	await browser.call("Input.insertText", { text });
}
