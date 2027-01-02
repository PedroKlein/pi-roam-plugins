// Focus as a person meets it: one goal in place of the sidebar, the other sessions parked with a note each, a rest while
// Pi works, and a way back into every session afterwards.
import assert from "node:assert/strict";
import { cp, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, it } from "node:test";
import { setTimeout as sleep } from "node:timers/promises";
import { BACKGROUND_CONTEXT as context, type SessionId, sessionOf, until, uuidv7 } from "@earendil-works/pi-roam/v1";
import { MyPreferences } from "@earendil-works/pi-roam/v1/preferences";
import { makeWorkspace, Things } from "@earendil-works/pi-roam/v1/server";
import { SessionControl, SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import { BROWSER_SKIP, callAnswer, DESKTOP, PHONE, SHOTS } from "@earendil-works/pi-roam/v1/testing";
import { Desk, type Focus, Focusing, Pacing, Parking, type Pomodoro } from "../contract.ts";
import { ask, chatting, here, leave, MAIN_BOX, press, reads } from "./chatting.ts";

const NOTE = "WANTED: Backups on the new disk.\nSTANDS: Last month is copied and compared.";
const GOAL = "Login sessions survive a restart";
const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;

afterEach(leave);

it("parks the others with a note, and picks them up one at a time", { skip: BROWSER_SKIP }, async () => {
	const { browser, server } = await at(DESKTOP);
	await ask(await sessionCalled("Backup job"), "Delete the old copy?");
	await sessionCalled("Feed order");
	await emptySession("Nothing said");

	await begin(GOAL, "Move them to Postgres", "Get the tests to pass");
	await reads("[data-to-park]", "Backups on the new disk.");
	await browser.type('[aria-label="Your words for Backup job"]', "Tell Rui.");
	await browser.screenshot(join(SHOTS, "focus-begin.png"));
	await browser.click("[data-begin-start]");

	await reads("[data-focus-goal]", GOAL);
	await reads("[data-focus-goal]", "50 minutes left");
	await reads("[data-focus-stack]", "2 sessions parked");
	assert.equal(await isVisible("[data-coding-browse]"), false);
	await browser.click('[data-focus-goal] [aria-label="Done: Move them to Postgres"]');
	await reads('[data-focus-goal] [data-step="current"]', "Get the tests to pass");

	await browser.click("[data-focus-stack]");
	await reads("[data-parked-note]", "Last month is copied and compared.");

	assert.equal(
		await browser.evaluate(`document.querySelector("[data-parked-note] [data-own-words]").value`),
		"Tell Rui.",
	);

	await browser.screenshot(join(SHOTS, "focus-parked.png"));
	await press("Back to focus", "[data-focus-page=parked]");

	await press("It is done", "[data-focus-goal]");
	await reads("[data-focus-page=pick-up]", `${GOAL} is done. 2 sessions wait`);
	await reads("[data-pick-up]", "Delete the old copy?");
	await browser.screenshot(join(SHOTS, "focus-pick-up.png"));
	await press("Yes", "[data-pick-up]", "label");
	await press("Submit", "[data-pick-up]");
	await reads("[data-focus-page=pick-up]", "1 session waits.");
	await reads("[data-parked-note]", "Feed order");
	await press("Open it", "[data-pick-up]");
	await browser.wait(`document.querySelector("[data-focus-page]") === null`);
	await browser.wait(`document.querySelector("[data-still-parked]") === null`);
	assert.equal(await isVisible("[data-coding-browse]"), true);

	await browser.click("[data-desk-row]");
	await reads("[data-desk]", "Done this week");
	assert.deepEqual(browser.errors, []);
	assert.deepEqual(server.errors, []);
});

it("keeps the goal and the notes when it is stopped", { skip: BROWSER_SKIP }, async () => {
	const { browser, server, goTo, session } = await at(DESKTOP);
	const backups = await sessionCalled("Backup job");
	await begin(GOAL);
	await browser.click("[data-begin-start]");
	await reads("[data-focus-stack]", "1 session parked");

	// Pi lists the last 50 sessions at first.
	for (let count = 0; count < 50; count += 1) {
		await emptySession(`Newer ${String(count)}`);
	}

	await goTo(session);
	await press("Stop", "[data-focus-goal]");
	await reads("[data-pick-up]", "Open it");
	await press("Not now", "[data-focus-page=pick-up]");
	await reads("[data-rail-now]", GOAL);
	await reads("[data-still-parked]", "1 session parked");

	await goTo(backups);
	await reads("[data-parked-here]", "Backups on the new disk.");
	await browser.screenshot(join(SHOTS, "focus-here.png"));
	await press("Got it", "[data-parked-here]");
	await browser.wait(`document.querySelector("[data-still-parked]") === null`);
	assert.deepEqual(browser.errors, []);
	assert.deepEqual(server.errors, []);
});

it("asks where to work, and starts a new session there with the goal", { skip: BROWSER_SKIP }, async () => {
	const opened = await at(DESKTOP);
	const { browser, server } = opened;
	await browser.click('[data-coding-rail-foot] [aria-label="Inbox"], [data-coding-sidebar] [aria-label^="Inbox"]');
	await browser.wait(`location.pathname.includes("~inbox")`);
	const inbox = await browser.evaluate<string>("location.pathname");
	await begin(GOAL);
	await reads("[data-begin]", "Where do you work on it?");
	await reads("[data-begin] fieldset", "Shop");
	await browser.screenshot(join(SHOTS, "focus-where.png"));
	assert.equal(await browser.evaluate(`document.querySelector("[data-begin] fieldset input").checked`), true);
	await browser.click("[data-begin-start]");

	await reads(MAIN_BOX, GOAL);
	await reads("[data-focus-goal]", GOAL);
	await reads("[data-first]", "What should Pi do first?");
	await browser.screenshot(join(SHOTS, "focus-begun.png"));
	await browser.click('button[aria-label="Send"]');
	await browser.wait(`document.querySelector("[data-transcript-answer]")`);
	assert.equal(await isVisible("[data-focus-goal]"), true);
	assert.equal(await browser.evaluate(`document.querySelectorAll("[data-in-focus][aria-current]").length`), 1);

	await opened.open(inbox);
	await browser.wait(`document.querySelector("[data-in-focus]:not([aria-current])")`);
	await browser.screenshot(join(SHOTS, "focus-astray.png"));
	await browser.click("[data-in-focus]");
	await reads("[data-transcript-answer]", "Backups on the new disk.");
	assert.deepEqual(browser.errors, []);
	assert.deepEqual(server.errors, []);
});

it("parks more of the others, and switches to one of them", { skip: BROWSER_SKIP }, async () => {
	const { browser, server } = await at(DESKTOP);
	await sessionCalled("Backup job");
	await sessionCalled("Feed order");
	await begin(GOAL);
	await reads("[data-offered]:has(:checked)", "Login sessions");
	await reads("[data-to-park]", "Backup job");
	await browser.evaluate(`document.querySelector('[aria-label="Leave out Backup job"]').click()`);
	await reads("[data-begin]", "1 other stays out.");
	await browser.click("[data-park-more]");
	await reads("[data-others]", "You left it out");
	await browser.screenshot(join(SHOTS, "focus-more.png"));
	await browser.click("[data-others] input");
	await press("Park 1 more", "[data-others]");
	await reads("[data-to-park]", "Backup job");

	await browser.click("[data-offered]:has(:checked) input");
	await reads("[data-to-park]", "Login sessions");
	await browser.click("[data-offered]:not(:has(:checked)):last-of-type input");
	await browser.click("[data-begin-start]");
	await reads("[data-focus-stack]", "2 sessions parked");
	await browser.wait(`document.querySelector("[data-not-in-focus]") === null`);

	await browser.click("[data-focus-stack]");

	await browser.wait(
		`[...document.querySelectorAll("[data-parked-note]")].filter((e) => e.innerText.includes("Last month")).length === 2`,
	);

	await press("Switch to this", "[data-parked-note]");
	await reads("[data-to-park]", "Feed order");
	assert.equal(await browser.evaluate(`document.querySelector("[data-goal]").value`), "Backups on the new disk.");
	await browser.click("[data-begin-start]");
	await reads("[data-focus-goal]", "Backups on the new disk.");
	await browser.click("[data-focus-stack]");
	await reads("[data-parked-note]", "Feed order");
	assert.deepEqual(browser.errors, []);
	assert.deepEqual(server.errors, []);
});

it("goes in rounds with breaks that the person starts, a longer one after four", { skip: BROWSER_SKIP }, async () => {
	const { browser, server } = await at(DESKTOP);
	await countRings();
	await begin(GOAL, "Get the tests to pass");
	await press("Pomodoro", "[data-begin]");
	await reads("[data-begin]", "After four rounds the break is 15 minutes.");
	await write("[data-begin] label + label input[type=number]", "20");
	await reads("[data-begin]", "After four rounds the break is 20 minutes.");
	await write("[data-begin] label + label input[type=number]", "5");
	await browser.screenshot(join(SHOTS, "focus-pomodoro.png"));
	await browser.click("[data-begin-start]");
	await reads("[data-focus-goal]", "Round 1 of 4, 25 minutes left");
	assert.equal(await browser.evaluate(`document.querySelector("[data-round-line]") === null`), true);

	await ends({ until: Date.now() + 1500 });
	await reads("[data-round-line]", "25 minutes are up.");
	await reads("[data-focus-goal]", "Round 1 of 4, time for a break");
	assert.equal(await browser.evaluate("globalThis.rings"), 1);
	await browser.screenshot(join(SHOTS, "focus-round.png"));
	await press("5 more minutes", "[data-round-line]");
	await reads("[data-focus-goal]", "Round 1 of 4, 5 minutes left");

	await ends({ until: Date.now() });
	await press("Take 5 minutes", "[data-round-line]");
	await reads("[data-focus-page=break]", "5 minutes of break");
	await browser.screenshot(join(SHOTS, "focus-break.png"));
	await press("Back early", "[data-focus-page=break]");
	await reads("[data-focus-page=break]", "Ready for round 2?");
	await reads("[data-focus-page=break]", "Get the tests to pass");
	await browser.screenshot(join(SHOTS, "focus-ready.png"));
	await press("Start round 2", "[data-focus-page=break]");
	await reads("[data-focus-goal]", "Round 2 of 4, 25 minutes left");
	await browser.wait(`document.querySelector("[data-focus-page]") === null`);

	await ends({ round: 4, until: Date.now() });
	await press("Take 15 minutes", "[data-round-line]");
	await press("Back early", "[data-focus-page=break]");
	await reads("[data-focus-page=break]", "Ready for four more rounds?");
	await press("Stop for now", "[data-focus-page=break]");
	await browser.wait(`document.querySelector("[data-focus-goal], [data-focus-page]") === null`);
	assert.deepEqual(browser.errors, []);
	assert.deepEqual(server.errors, []);
});

it("takes sessions in, up to as many as the person allows", { skip: BROWSER_SKIP }, async () => {
	const { browser, server, session, goTo } = await at(DESKTOP);
	const backups = await sessionCalled("Backup job");
	const feed = await sessionCalled("Feed order");
	await begin(GOAL);
	await press("Up to 3", "[data-begin]");
	await press("Up to 1", "[role=menu]", "[role=menuitem]");
	await reads("[data-begin]", "Up to 1");
	await browser.click("[data-offered]:not(:has(:checked)) input");
	await reads("[data-offered]:has(:checked)", "Feed order");
	await reads("[data-begin]", "1 picked");
	await press("Up to 1", "[data-begin]");
	await press("Up to 3", "[role=menu]", "[role=menuitem]");
	await reads("[data-begin]", "Up to 3");
	await browser.screenshot(join(SHOTS, "focus-several.png"));
	await browser.click("[data-begin-start]");
	await reads("[data-in-focus][aria-current]", "Feed order");
	await reads("[data-focus-stack]", "2 sessions parked");

	await goTo(backups);
	await reads("[data-not-in-focus]", `You are focusing on ${GOAL}`);
	await browser.screenshot(join(SHOTS, "focus-elsewhere.png"));
	await press("Back to focus", "[data-not-in-focus]");
	await reads("[data-in-focus][aria-current]", "Feed order");
	await goTo(backups);
	await press("I need this one too", "[data-not-in-focus]");
	await reads("[data-in-focus][aria-current]", "Backup job");
	await reads("[data-focus-stack]", "1 session parked");

	await browser.click("[data-add-session]");
	await press("A new session in Shop", "[role=menu]", "[role=menuitem]");
	await reads(MAIN_BOX, GOAL);
	await browser.wait(`document.querySelectorAll("[data-in-focus]").length === 3`);
	await browser.wait(`document.querySelector("[data-add-session], [data-not-in-focus]") === null`);
	await ask(feed, "Newest first?");
	await reads('[data-in-focus="needs-you"]', "Feed order");
	await browser.screenshot(join(SHOTS, "focus-three.png"));
	await browser.click('[data-in-focus="needs-you"]');
	await reads("[data-in-focus][aria-current]", "Feed order");

	await goTo(session);
	await reads("[data-not-in-focus]", "Your focus has its 3 sessions.");
	await press("Swap with…", "[data-not-in-focus]");
	await browser.wait(`document.querySelector("[role=menuitem]")`);
	await browser.screenshot(join(SHOTS, "focus-full.png"));
	await press("Feed order\nPi needs you", "[role=menu]", "[role=menuitem]");
	await reads("[data-in-focus][aria-current]", "Login sessions");
	await browser.wait(`document.querySelector("[data-not-in-focus]") === null`);
	await browser.click("[data-focus-stack]");
	await reads("[data-parked-note]", "Feed order");
	assert.deepEqual(browser.errors, []);
	assert.deepEqual(server.errors, []);
});

it("changes a round on the way, and stops its clock", { skip: BROWSER_SKIP }, async () => {
	const { browser, server } = await at(DESKTOP);
	await begin(GOAL, "Get the tests to pass");
	await press("Pomodoro", "[data-begin]");
	await browser.click("[data-begin-start]");
	await reads("[data-focus-goal]", "Round 1 of 4, 25 minutes left");
	await browser.click('[aria-label="More for this round"]');
	await write("[data-round-more] input", "40");
	await write("[data-round-more] label + label input", "8");
	await reads("[data-focus-goal]", "Round 1 of 4, 25 minutes left");
	await press("Start this round again", "[data-round-more]");
	await reads("[data-focus-goal]", "Round 1 of 4, 40 minutes left");

	await ends({ until: Date.now() + 17.5 * MINUTE_MS });
	await reads("[data-focus-goal]", "18 minutes left");
	await browser.click('[aria-label="Pause"]');
	await reads("[data-focus-goal]", "Paused, 18 minutes left");
	await browser.screenshot(join(SHOTS, "focus-paused.png"));
	await later(HOUR_MS);
	await sleep(1500);
	await reads("[data-focus-goal]", "Paused, 18 minutes left");
	await browser.click('[aria-label="More for this round"]');
	await browser.screenshot(join(SHOTS, "focus-controls.png"));
	await press("5 more minutes", "[data-round-more]");
	await reads("[data-focus-goal]", "Paused, 23 minutes left");
	await browser.click('[aria-label="Go on"]');
	await reads("[data-focus-goal]", "Round 1 of 4, 23 minutes left");

	await browser.click('[aria-label="Take the break now"]');
	await reads("[data-focus-page=break]", "8 minutes of break");
	await browser.escape();
	await reads("[data-focus-goal]", "Break, 8 minutes left");
	await browser.screenshot(join(SHOTS, "focus-resting.png"));
	await browser.click('[data-focus-goal] [aria-label="Start round 2"]');
	await reads("[data-focus-goal]", "Round 2 of 4, 40 minutes left");
	assert.deepEqual(browser.errors, []);
	assert.deepEqual(server.errors, []);
});

it("stops its clock, gives more time, and is over once its goal is done", { skip: BROWSER_SKIP }, async () => {
	const { browser, server, as } = await at(DESKTOP);

	const focus = async () =>
		(await server.client(as, context)).root(async (ctx) => {
			const { current } = await ctx.get(MyPreferences, { key: Focusing.name });

			return (await until(current, () => true, ctx)).value as Focus | null;
		}, context);

	await begin(GOAL);
	await press("25 min", "[data-begin]");
	await browser.click("[data-begin-start]");
	await reads("[data-focus-goal]", "25 minutes left");
	await browser.click('[aria-label="Pause"]');
	await reads("[data-focus-goal]", "Paused, 25 minutes left");
	// A paused focus stays one for Away and Pets.
	await eventually(async () => (await focus())?.until === null);

	await later(HOUR_MS);
	await browser.click('[aria-label="Go on"]');
	await browser.wait(`document.querySelector('[aria-label="Pause"]')`);
	await reads("[data-focus-goal]", "25 minutes left");
	await later(HOUR_MS);
	await reads("[data-focus-goal]", "Time is up");
	await press("10 more minutes", "[data-focus-goal]");
	await reads("[data-focus-goal]", "10 minutes left");

	await (await server.client(as, context)).root(async (ctx) => {
		const { kept, finish } = await ctx.get(Desk, {});
		const [goal] = await until(kept, (all) => all.length > 0, ctx);
		assert.ok(goal);
		await finish({ id: goal.id, done: true }, ctx);
	}, context);

	await browser.wait(`document.querySelector("[data-focus-side]") === null`);
	await eventually(async () => (await focus()) === null);
	assert.deepEqual(browser.errors, []);
	assert.deepEqual(server.errors, []);
});

it("says when the model wrote no note, and removes one or all", { skip: BROWSER_SKIP }, async () => {
	const { browser, server } = await chatting(DESKTOP, "I can't tell.");
	const names = ["Backup job", "Feed order", "Old invoices", "Search box"];

	for (const name of names) {
		await sessionCalled(name);
	}

	await begin(GOAL);
	await reads("[data-no-note]", "Pi couldn't write a note here.");
	await browser.click("[data-begin-start]");
	await browser.click("[data-focus-stack]");
	await reads("[data-focus-page=parked]", "4 sessions parked");
	await reads("[data-parked-note]", "Pi couldn't write a note here.");
	await browser.screenshot(join(SHOTS, "focus-no-note.png"));
	await press("Remove note", "[data-parked-note]");
	await reads("[data-focus-page=parked]", "3 sessions parked");
	await press("Back to focus", "[data-focus-page=parked]");
	await press("Stop", "[data-focus-goal]");

	await reads("[data-focus-page=pick-up]", "3 sessions wait");
	await browser.wait(`document.activeElement?.textContent === "Not now"`);
	await press("Skip", "[data-pick-up]");
	await reads("[data-focus-page=pick-up]", "2 sessions wait");
	await browser.screenshot(join(SHOTS, "focus-remove-all.png"));
	await press("Remove all 3", "[data-focus-page=pick-up]");
	await press("Close", "[data-focus-page=pick-up]");
	await browser.wait(`document.querySelector("[data-still-parked]") === null`);

	for (const name of names) {
		await reads("[data-coding-sidebar]", name);
	}

	assert.deepEqual(browser.errors, []);
	assert.deepEqual(server.errors, []);
});

it("says when a session doesn't answer, and tries again", { skip: BROWSER_SKIP }, async (test) => {
	const silent = await mkdtemp(join(import.meta.dirname, "../../../silent-"));
	test.after(async () => rm(silent, { recursive: true }));

	await cp(join(import.meta.dirname, ".."), silent, {
		recursive: true,
		filter: (path) => !/worker\.ts$|\/(test|images)$/.test(path),
	});

	const { browser } = await chatting(DESKTOP, NOTE, undefined, silent);
	await sessionCalled("Backup job");
	await begin(GOAL);
	await reads("[data-to-park]", "Writing down where you were…");
	await sleep(15_000);
	await reads("[data-no-note]", "This session doesn't answer, so there is no note.");
	await browser.screenshot(join(SHOTS, "focus-silent.png"));
	await press("Try again", "[data-to-park]");
	await reads("[data-to-park]", "Writing down where you were…");
	await browser.click("[data-begin-start]");
	await reads("[data-focus-stack]", "1 session parked");
});

it("has notes written by the tab in sight only", { skip: BROWSER_SKIP }, async () => {
	const { browser, server, as } = await at(DESKTOP);
	const session = await sessionCalled("Backup job");

	const look = async (state: string) =>
		browser.evaluate(`{
			Object.defineProperty(document, "visibilityState", { value: ${JSON.stringify(state)}, configurable: true });
			document.dispatchEvent(new Event("visibilitychange"));
		}`);

	await look("hidden");

	const wanted = await (await server.client(as, context)).root(async (ctx) => {
		const { parked, park } = await ctx.get(Parking, {});
		await park({ sessions: [{ session, name: "Backup job" }] }, ctx);
		await sleep(3000);
		const [unseen] = await until(parked, (all) => all.length === 1, ctx);
		assert.equal(unseen?.standing, null);
		await look("visible");

		return (await until(parked, ([one]) => one !== undefined && one.standing !== null, ctx))[0]?.standing?.wanted;
	}, context);

	assert.equal(wanted, "Backups on the new disk.");
});

it("offers what Pi changed meanwhile, or a rest until it is done", { skip: BROWSER_SKIP }, async (test) => {
	const folder = await mkdtemp(join(tmpdir(), "adhd-"));
	test.after(async () => rm(folder, { recursive: true }));
	const command = `until [ -e ${folder}/done ]; do sleep 0.1; done`;
	const { browser, server, session } = await at(DESKTOP, callAnswer("bash", { command }));
	await countRings();
	await begin(GOAL);
	await browser.click("[data-begin-start]");
	await reads("[data-focus-goal]", GOAL);
	assert.equal(await isVisible("[data-pane-tabs]"), false);
	await say(session, "Run the tests.");
	await press("Read what changed", "[data-meanwhile]");
	await reads("[data-pane-tabs]", "Changes");
	assert.equal(await isVisible("[data-pane-solo^=side] [data-pane-group-end] button"), true);
	await browser.screenshot(join(SHOTS, "focus-changes.png"));
	await browser.click("[data-pane-solo^=side] [data-pane-close]");
	await browser.wait(`document.querySelectorAll("[data-pane-tabs]").length === 1`);

	await browser.click("[data-rest-now]");
	await browser.wait(`document.querySelector("[data-rest=works]")`);
	await browser.type("[data-mind]", "Order beans");
	await browser.enter();
	await reads("[data-rest]", "It is on your Desk.");
	assert.equal(await browser.evaluate("globalThis.rings"), 0);
	await writeFile(join(folder, "done"), "");
	await browser.wait(`document.querySelector("[data-rest=done]")`);
	assert.equal(await browser.evaluate("globalThis.rings"), 1);
	await press("Back to the chat", "[data-rest]");
	await browser.wait(`document.querySelector("[data-focus-page], [data-meanwhile]") === null`);

	// Roam's own Changes pane warns that it reads "comments" and doesn't use them.
	assert.deepEqual(
		browser.errors.filter((error) => !error.includes('"comments"')),
		[],
	);

	assert.deepEqual(server.errors, []);
});

it("shows the goal above the chat on a phone", { skip: BROWSER_SKIP }, async () => {
	const { browser, server } = await at(PHONE);
	await sessionCalled("Backup job");
	await browser.click("[data-coding-rail-open]");
	await begin(GOAL, "Move them to Postgres");
	await browser.click("[data-begin-start]");
	await reads("[data-goal-above]", GOAL);
	await reads("[data-goal-above]", "Move them to Postgres");
	await press("1 parked", "[data-meanwhile]");
	await reads("[data-parked-note]", "Backup job");
	await browser.colorScheme("dark");
	await browser.screenshot(join(SHOTS, "focus-phone.png"));
	assert.deepEqual(browser.errors, []);
	assert.deepEqual(server.errors, []);
});

/** A session whose model says NOTE, to its chat and to what the plugin asks it on the side. */
async function at(viewport: Parameters<typeof chatting>[0], second?: string) {
	return chatting(viewport, NOTE, second);
}

/** Counts the sounds the page plays from now on. */
async function countRings(): Promise<void> {
	await here().browser.evaluate(`{
		const Audio = AudioContext;
		globalThis.rings = 0;
		globalThis.AudioContext = class extends Audio { constructor() { super(); globalThis.rings += 1; } };
	}`);
}

async function eventually(isSo: () => Promise<boolean>): Promise<void> {
	for (let left = 50; !(await isSo()); left -= 1) {
		assert.ok(left > 0);
		await sleep(100);
	}
}

/** Changes the round that goes on. */
async function ends(round: Partial<Pomodoro>): Promise<void> {
	const { server, as } = here();

	await (await server.client(as, context)).root(async (ctx) => {
		const kept = await ctx.get(MyPreferences, { key: Pacing.name });
		const { value } = (await kept.current.watch(ctx)).value as { readonly value: Pomodoro };
		const since = round.until === undefined ? value.since : round.until - (value.until - value.since);
		await kept.set({ version: Pacing.version, value: { ...value, since, ...round } }, ctx);
	}, context);
}

/** Types over what a field holds. */
async function write(selector: string, text: string): Promise<void> {
	await here().browser.evaluate(`document.querySelector(${JSON.stringify(selector)}).value = ""`);
	await here().browser.type(selector, text);
}

/** Moves the page's clock on. */
async function later(ms: number): Promise<void> {
	await here().browser.evaluate(`{ const now = Date.now; Date.now = () => now() + ${String(ms)}; }`);
}

function byAna() {
	return { kind: "person", person: here().as.person } as const;
}

/** Another session in which something was said. */
async function sessionCalled(name: string): Promise<SessionId> {
	const session = await emptySession(name);
	await say(session, "Move the backups.");

	return session;
}

async function emptySession(name: string): Promise<SessionId> {
	return here().server.host.root(async (ctx) => {
		const make = { workspace: here().home, name, input: {}, by: byAna() };

		return sessionOf((await makeWorkspace(await ctx.get(Things, {}), SessionWorkspace, make, ctx)).workspace);
	}, context);
}

async function say(session: SessionId, text: string): Promise<void> {
	await here().server.host.root(async (ctx) => {
		const control = await ctx.get(SessionControl, { session });
		await control.send({ text, author: { ...byAna(), name: "Ana" }, requestId: uuidv7() }, ctx);
	}, context);
}

async function begin(goal: string, ...steps: readonly string[]): Promise<void> {
	const { browser } = here();
	await browser.click("[data-focus-row]");
	await browser.wait(`document.activeElement?.matches("[data-goal]")`);
	await browser.type("[data-goal]", goal);

	for (const step of steps) {
		await browser.type("[data-small-step]", step);
		await browser.enter();
		await reads("[data-begin]", step);
	}
}

async function isVisible(selector: string): Promise<boolean> {
	return here().browser.evaluate(
		`document.querySelector(${JSON.stringify(selector)}).checkVisibility({ visibilityProperty: true })`,
	);
}
