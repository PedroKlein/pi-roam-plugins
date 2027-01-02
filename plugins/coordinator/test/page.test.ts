// A coordinator as a person meets it on the page: made from "New…", its threads beside the chat, a question answered
// there; and in a Workstream of the Places plugin.
import assert from "node:assert/strict";
import { rm } from "node:fs/promises";
import { join } from "node:path";
import { afterEach, beforeEach, it } from "node:test";
import { fileURLToPath } from "node:url";
import {
	BACKGROUND_CONTEXT as context,
	idOf,
	type KindName,
	type SessionId,
	ThingsList,
	until,
	Workspace,
	type WorkspaceId,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import { SessionDefaultsKind } from "@earendil-works/pi-roam/v1/sessions";
import {
	BROWSER_SKIP,
	callAnswer,
	DESKTOP,
	type OpenedPage,
	openPage,
	owner,
	SHOTS,
	targetPath,
} from "@earendil-works/pi-roam/v1/testing";
import {
	addDesk,
	answersWith,
	archive,
	as,
	chat,
	must,
	newProject,
	PLUGINS,
	piOf,
	script,
	sessionCalled,
	start,
} from "./world.ts";

const ASK = fileURLToPath(new URL("../../ask/", import.meta.url));
const PLACES = fileURLToPath(new URL("../../places/", import.meta.url));
const FIELD = '[contenteditable="true"]';

let page: OpenedPage;
let folder = "";
let place: WorkspaceId;

const STORE = {
	label: "Reason",
	prompt: "Show the reason for a refund to the customer?",
	type: "single",
	options: [{ label: "Only the amount and date" }, { label: "Also the reason" }],
};

const ask = script(`tools.pedroklein__ask__tools__ask(${JSON.stringify({ questions: [STORE] })})`);

beforeEach(async () => {
	if (BROWSER_SKIP !== false) {
		return;
	}

	page = await openPage(
		{ plugins: [...PLUGINS, ASK, PLACES], as: owner, viewport: { ...DESKTOP, width: 1280, height: 760 } },
		context,
	);

	({ folder, place } = await newProject(page.server, page.as, [ask, "I asked.", "The order page shows it."]));
});

afterEach(async () => {
	if (BROWSER_SKIP === false) {
		await page.close(context);
		await rm(folder, { recursive: true, force: true });
	}
});

it(
	"is made in a place from the page, for everyone also where sessions are Private",
	{ skip: BROWSER_SKIP },
	async () => {
		const { browser } = page;
		await sessionsArePrivate();
		await page.open(`${await pathTo(place)}?modal=pedroklein.coordinator.new/${place}`);
		await browser.wait('document.querySelector("[data-create]:not(:disabled)") !== null');
		await shot("new");
		await browser.wait('document.querySelector("[data-things-private-choice][aria-checked=true]") !== null');
		await browser.click("[data-things-private-choice]");
		await browser.click("[data-create]");
		await browser.wait(shows("No threads yet"));
		const session = await sessionCalled({ server: page.server, owner: page.as, place }, "Coordinator");

		const info = await as(
			page,
			page.as,
			async (ctx) => (await ctx.get(Workspace, { workspace: session })).info.value,
		);

		assert.equal(info.present && info.private, false);
		assert.equal(await browser.evaluate('document.querySelectorAll("[data-open-threads]").length'), 1);
		noErrors();
	},
);

it("shows its threads beside the chat, and takes the answer to a question there", { skip: BROWSER_SKIP }, async () => {
	const { browser } = page;
	const world = { server: page.server, owner: page.as, place };
	const session = await chat(world, "Coordinator");
	await addDesk(page.server, page.as, session);

	await answersWith(world, session, [
		script(start({ name: "Refunds in the order page", task: "Show refunds in the order page." })),
		"I started a thread for the order page.",
		"The thread asks you one thing: should customers see the reason for a refund?",
		"The order page now shows each refund with its reason.",
	]);

	await chat(world, "Try the new date picker");
	await page.open(await pathTo(session));
	await browser.wait(shows("No threads yet"));
	await browser.type(FIELD, "Customers should see their refund in the order page.");
	await browser.click('button[aria-label="Send"]');
	await browser.wait(`${inGroup("attention", "[data-asked]")}?.innerText.includes("Also the reason")`);
	await browser.wait(`${inGroup("others", "button")}?.innerText === "Let it report"`);
	await browser.wait(shows("The thread asks you one thing"));
	await shot("asked");
	await browser.evaluate(`${labelled("Also the reason")}.click()`);
	await browser.evaluate(`${labelled("Send answer")}.click()`);
	await browser.wait(shows("The order page now shows each refund"));
	await browser.wait(`${inGroup("done", "[data-thread]")} !== null`);
	await browser.evaluate(`${inGroup("others", "button")}.click()`);
	await browser.wait(`document.querySelectorAll("[data-group=done] [data-thread]").length === 2`);
	await shot("done");
	await browser.click(DONE);
	assert.equal(await browser.evaluate(`${inGroup("done", "[data-thread]")} === null`), true);
	await page.open(await pathTo(session));
	await browser.wait(`document.querySelector('${DONE}')?.ariaExpanded === "false"`);
	assert.equal(await browser.evaluate(`${inGroup("done", "[data-thread]")} === null`), true);
	await shot("done-folded");
	await browser.evaluate(`${button("Archive all")}.click()`);
	await browser.wait(`${inGroup("archived", "[aria-expanded]")}?.innerText.includes("2")`);
	assert.equal(await browser.evaluate(`document.querySelector('${DONE}')`), null);
	await browser.click("[data-group=archived] [aria-expanded]");
	await browser.wait(`document.querySelectorAll("[data-archived]").length === 2`);
	await shot("archived");
	await browser.evaluate(`${button("Bring back")}.click()`);
	await browser.wait(`document.querySelectorAll("[data-archived]").length === 1`);
	await browser.click(DONE);
	await browser.wait(`document.querySelectorAll("[data-group=done] [data-thread]").length === 1`);
	noErrors();
});

it(
	"shows a stopped thread on top, and says when one is archived and brought back",
	{ skip: BROWSER_SKIP },
	async () => {
		const { browser } = page;
		const script30 = callAnswer("bash", { command: "sleep 30" });
		const other = await newProject(page.server, page.as, [script30, "It refunds now."], "Refunds");
		({ place } = other);
		const world = { server: page.server, owner: page.as, place };
		const session = await chat(world, "Coordinator");
		await addDesk(page.server, page.as, session);

		const on = (archived: boolean, call: string): string =>
			callAnswer("codemode", {
				code: `const [{ session }] = await tools.list_threads({ archived: ${String(archived)} }); await tools.${call};`,
			});

		await answersWith(world, session, [
			script(start({ name: "Refund endpoint", task: "Add an endpoint for refunds." })),
			"I started it.",
			on(false, "stop_thread({ session })"),
			"Stopping.",
			"It was stopped.",
			on(false, "archive_threads({ sessions: [session] })"),
			"Put away.",
			on(true, 'tell_thread({ session, message: "Go on." })'),
			"It goes on.",
			"It is done.",
		]);

		const tell = async (text: string, answer: string): Promise<void> => {
			await browser.type(FIELD, text);
			await browser.click('button[aria-label="Send"]');
			await browser.wait(shows(answer));
		};

		await page.open(await pathTo(session));
		await browser.wait(shows("No threads yet"));
		await tell("Refunds, please.", "I started it.");
		await tell("Stop it.", "It was stopped.");
		await browser.wait(`${inGroup("attention", "[data-thread]")}?.innerText.includes("Stopped.")`);
		await shot("attention");
		await tell("Put it away.", "Put away.");
		await browser.wait(shows("Archived the thread Refund endpoint"));
		await browser.wait(`${inGroup("archived", "[aria-expanded]")} !== null`);
		await tell("Go on after all.", "It is done.");
		await browser.wait(shows("Brought back the thread Refund endpoint"));
		await browser.wait(`${inGroup("done", "[data-thread]")} !== null`);
		await shot("brought-back");
		noErrors();
		await rm(other.folder, { recursive: true, force: true });
	},
);

it("sends a message to another coordinator as the person changed it", { skip: BROWSER_SKIP }, async () => {
	const { browser } = page;
	const world = { server: page.server, owner: page.as, place };
	const session = await chat(world, "Checkout");
	const search = await newProject(page.server, page.as, ["I will look."], "Search");
	const other = await chat({ ...world, place: search.place }, "Coordinator");
	await addDesk(page.server, page.as, session);
	await addDesk(page.server, page.as, other);
	const letter = JSON.stringify({ to: "Search", message: "Refunds are" });
	await answersWith(world, session, [script(`tools.write_coordinator(${letter})`), "Send it if it is right."]);
	await page.open(await pathTo(session));
	await browser.wait(shows("No threads yet"));
	await browser.type(FIELD, "Tell search.");
	await browser.click('button[aria-label="Send"]');
	await browser.wait('document.querySelector("[data-letter] textarea") !== null');
	await browser.wait(shows("Only you can read it there."));
	await browser.evaluate('document.querySelector("[data-letter] textarea").setSelectionRange(99, 99)');
	await browser.type("[data-letter] textarea", " new.");
	await browser.click("[data-letter-send]");
	await browser.wait(shows("Sent to Search. The answer will come here."));
	({ place } = search);
	await page.open(await pathTo(other));
	await browser.wait(shows("I will look."));
	await browser.wait(shows("The coordinator of Home, sent by"));
	await rm(search.folder, { recursive: true, force: true });
	await browser.wait(shows("Refunds are new."));
	noErrors();
});

it("is a Workstream's own, made by the first message to it", { skip: BROWSER_SKIP }, async () => {
	const { browser } = page;

	place = await workstream();
	await page.open(await pathTo(place));
	await browser.wait('document.querySelector("[data-send-to=session]") !== null');
	await shot("workstream-before");
	assert.equal(await browser.evaluate('document.querySelector("[data-place-threads]")'), null);
	await browser.type(FIELD, "Show the refunds.");
	await browser.evaluate(`${sendTo("Coordinator")}.click()`);
	await browser.wait('document.querySelector("[data-send-to=coordinator]") !== null');
	await browser.wait(`document.querySelector('${FIELD}')?.innerText.includes("Show the refunds.")`);
	await browser.click('button[aria-label="Send"]');
	await browser.wait('document.querySelector("[data-threads]") !== null');
	await browser.wait(shows("I asked."));
	const world = { server: page.server, owner: page.as, place };
	const session = await sessionCalled(world, "Coordinator");
	const mine = await chat(world, "Refunds in the order page");
	await browser.wait(`${inGroup("others", "button")} !== null`);
	await browser.evaluate(`${inGroup("others", "button")}.click()`);
	await browser.wait(`${inGroup("done", "[data-thread]")} !== null`);
	await page.open(await pathTo(place));
	await browser.wait(`document.querySelector("[data-place-threads] [data-thread='${mine}']") !== null`);
	assert.equal(await browser.evaluate('document.querySelector("[data-send-to]").dataset.sendTo'), "coordinator");
	await shot("workstream-used");
	await browser.type(FIELD, "And the mails?");
	await browser.click('button[aria-label="Send"]');
	await browser.wait(`location.pathname.endsWith("${session}")`);
	await browser.wait(shows("And the mails?"));
	noErrors();
});

it("opens the coordinator a place has instead of making another", { skip: BROWSER_SKIP }, async () => {
	const { browser } = page;
	const world = { server: page.server, owner: page.as, place };
	const session = await chat(world, "Coordinator");
	await addDesk(page.server, page.as, session);
	await chat(world, "Try the new date picker");
	await page.open(`${await pathTo(place)}?modal=pedroklein.coordinator.new/${place}`);
	await browser.wait(shows("Home has a coordinator"));
	await shot("has-one");
	await browser.click("[data-open-it]");
	await browser.wait(`location.pathname.endsWith("${session}")`);
	await browser.wait(`${mark(session)}.content === '""'`);
	const rows = `[...document.querySelectorAll('[data-coding-item-of=session]')].sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top)`;
	assert.equal(await browser.evaluate(`${rows}[0].dataset.codingItem`), session);
	await shot("sidebar");
	noErrors();
});

it("brings an archived coordinator back with the next message to it", { skip: BROWSER_SKIP }, async () => {
	const { browser } = page;
	place = await workstream();
	const world = { server: page.server, owner: page.as, place };
	const session = await chat(world, "Coordinator");
	await addDesk(page.server, page.as, session);
	await answersWith(world, session, ["I am back."]);
	await archive(world, session, true);
	await page.open(await pathTo(place));
	await browser.wait(shows("It is archived. Your message brings it back."));
	await shot("archived-coordinator");
	await browser.type(FIELD, "How far are we?");
	await browser.click('button[aria-label="Send"]');
	await browser.wait(`location.pathname.endsWith("${session}")`);
	await browser.wait(shows("I am back."));
	noErrors();
});

it("makes a second coordinator from before a normal session", { skip: BROWSER_SKIP }, async () => {
	const { browser } = page;
	const world = { server: page.server, owner: page.as, place };
	const session = await chat(world, "Coordinator");
	await addDesk(page.server, page.as, session);
	const elsewhere = await newProject(page.server, page.as, ["ok"], "Elsewhere");
	const second = await chat({ ...world, place: elsewhere.place }, "Main");
	await addDesk(page.server, page.as, second);

	await as(page, page.as, async (ctx) =>
		must(withTicks(await ctx.get(Workspace, { workspace: elsewhere.place }), "move")).moveWorkspace(
			{ workspace: second, to: place },
			ctx,
		),
	);

	await page.open(await pathTo(session));
	await browser.wait(shows("No threads yet"));
	assert.equal(await browser.evaluate('document.querySelector("[data-second]")'), null);
	await page.open(await pathTo(second));
	await browser.wait(shows("Home already has a coordinator"));
	await shot("second");
	await browser.evaluate(`${button("Make this a normal session")}.click()`);
	await browser.wait(shows("Make this a normal session?"));

	await browser.evaluate(
		'[...document.querySelectorAll("button")].find((b) => b.innerText === "Make it normal").click()',
	);

	await browser.wait('document.querySelector("[data-threads]") === null');
	await browser.wait('document.querySelector("[data-open-threads]") === null');
	await rm(elsewhere.folder, { recursive: true, force: true });
	noErrors();
});

const sessionsArePrivate = async (): Promise<unknown> =>
	as(page, page.as, async (ctx) => {
		const { list } = await ctx.get(ThingsList, { workspace: place, kind: SessionDefaultsKind.name, from: "here" });
		const [row] = (await until(list, ({ rows }) => rows.length > 0, ctx)).rows;
		const thing = must(row && idOf(SessionDefaultsKind, row));
		const defaults = await ctx.get(SessionDefaultsKind.contract, { workspace: place, thing });

		return must(withTicks(defaults, "edit")).setFields({ shared: false }, ctx);
	});

const workstream = async (): Promise<WorkspaceId> =>
	as(page, page.as, async (ctx) => {
		const above = must(withTicks(await ctx.get(Workspace, { workspace: place }), "make"));
		const kind = "pedroklein.places.workstream" as KindName;

		return (await above.makeWorkspace({ kind, name: "New checkout", input: {} }, ctx)).workspace;
	});

const mark = (session: SessionId): string =>
	`getComputedStyle(document.querySelector('[data-coding-row="${session}"] [data-coding-row-name]') ?? document.body, "::before")`;

const DONE = "[data-group=done] [aria-expanded]";

const button = (label: string): string =>
	`[...document.querySelectorAll("[data-threads] button")].find((b) => b.innerText === ${JSON.stringify(label)})`;

const sendTo = (label: string): string =>
	`[...document.querySelectorAll("[data-send-to] button")].find((b) => b.innerText === ${JSON.stringify(label)})`;

const pathTo = async (workspace: WorkspaceId | SessionId): Promise<string> => {
	const pi = await piOf(page.server);
	const last = workspace as string as WorkspaceId;

	const { parent } = await page.server.host.root(
		async (ctx) => (await ctx.get(Workspace, { workspace: place })).info.value,
		context,
	);

	const above = parent === null || parent === pi ? [pi, place] : [pi, parent, place];

	return targetPath(last === place ? above : [...above, last], { kind: "workspace", workspace: last });
};

const shows = (text: string): string => `document.body.innerText.includes(${JSON.stringify(text)})`;

const inGroup = (group: string, selector: string): string =>
	`document.querySelector(${JSON.stringify(`[data-group="${group}"] ${selector}`)})`;

const labelled = (text: string): string =>
	`[...document.querySelectorAll("[data-asked] :is(button, label, [role=radio])")].find((e) => e.innerText.includes(${JSON.stringify(text)}))`;

function noErrors(): void {
	assert.deepEqual(page.browser.errors, []);
	assert.deepEqual(page.server.errors, []);
}

const shot = async (name: string): Promise<unknown> => page.browser.screenshot(join(SHOTS, `coordinator-${name}.png`));
