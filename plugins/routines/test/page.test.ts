// Routines as a person meets them: one built by hand, one an agent drafted, one that paused itself, and a session's
// wake-up.
import assert from "node:assert/strict";
import { join } from "node:path";
import { afterEach, beforeEach, it } from "node:test";
import { fileURLToPath } from "node:url";
import { BACKGROUND_CONTEXT as context, sessionOf, type WorkspaceId } from "@earendil-works/pi-roam/v1";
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
	Place,
	SHOTS,
	TEST_MODEL_PROVIDER,
	TEST_PLACES,
	targetPath,
	testModelProvider,
} from "@earendil-works/pi-roam/v1/testing";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const BOX = '[contenteditable="true"]';

let page: OpenedPage | undefined;

beforeEach(() => {
	page = undefined;
});

afterEach(async () => page?.close(context));

const script = (tool: string, args: object): string =>
	callAnswer("codemode", {
		code: `await tools.pedroklein__routines__${tool}(${JSON.stringify(args)}); return "ok";`,
	});

/** A person at a session in Shop / Backend, whose agents say `answers` in turn. */
async function at(answers: readonly string[]): Promise<OpenedPage> {
	page = await openPage({ plugins: [ROOT, TEST_MODEL_PROVIDER, TEST_PLACES], as: owner, viewport: DESKTOP }, context);

	const { server, as } = page;
	const by = { kind: "person", person: as.person } as const;

	const placed = async (name: string, workspace?: WorkspaceId): Promise<WorkspaceId> =>
		server.host.root(async (ctx) => {
			const things = await ctx.get(Things, {});
			const place = { workspace: workspace ?? (await things.pi({}, ctx)), name, input: {}, by };

			return (await makeWorkspace(things, Place, place, ctx)).workspace;
		}, context);

	const shop = await placed("Shop");
	const backend = await placed("Backend", shop);

	const provider = await testModelProvider(
		server,
		{ workspace: shop, by: as, script: answers, name: "Demo" },
		context,
	);

	const model = { provider, model: ids.model("faux-1"), thinking: "off" } as const;

	const path = await server.host.root(async (ctx) => {
		const things = await ctx.get(Things, {});
		const defaults = { model, location: null, shared: true, opensWith: null };
		await makeThing(things, SessionDefaultsKind, { workspace: shop, name: "Defaults", input: { defaults }, by }, ctx);
		const made = { workspace: backend, name: "Fix the build", input: {}, by };
		const session = sessionOf((await makeWorkspace(things, SessionWorkspace, made, ctx)).workspace);

		return targetPath([await things.pi({}, ctx), shop, backend, session], { kind: "workspace", workspace: session });
	}, context);

	await page.open(path);

	return page;
}

const open = (): OpenedPage["browser"] => {
	assert(page);

	return page.browser;
};

const reads = async (selector: string, text: string): Promise<unknown> =>
	open().wait(
		`[...document.querySelectorAll(${JSON.stringify(selector)})].some((e) => e.innerText.includes(${JSON.stringify(text)}))`,
	);

const gone = async (selector: string): Promise<unknown> =>
	open().wait(`document.querySelector(${JSON.stringify(selector)}) === null`);

/** Presses the button, link or choice inside `within` that reads `label`. */
async function press(label: string, within = "body"): Promise<void> {
	const found = `[...document.querySelectorAll(${JSON.stringify(within)})].flatMap((e) => [...e.querySelectorAll("button, a, [role=option], [role^=menuitem], [role=radio]")]).find((e) => e.checkVisibility() && !e.disabled && e.innerText.trim().startsWith(${JSON.stringify(label)}))`;
	await open().wait(found);
	await open().evaluate(`${found}.click()`);
}

/** Replaces what the field called `label` holds. */
async function fill(label: string, text: string): Promise<void> {
	const field = `[...document.querySelectorAll("label")].find((e) => e.innerText === ${JSON.stringify(label)})?.control`;
	await open().wait(field);
	await open().evaluate(`(${field}.focus(), ${field}.select())`);
	await open().call("Input.insertText", { text });
}

async function say(text: string): Promise<void> {
	await open().type(BOX, text);
	await open().click('button[aria-label="Send"]');
}

const clean = (): void => {
	assert(page);
	assert.deepEqual(page.browser.errors, []);
	assert.deepEqual(page.server.errors, []);
};

it("builds a routine by hand, runs it, turns it off and gives it a memory", { skip: BROWSER_SKIP }, async () => {
	const { browser } = await at(["Two links are dead."]);
	await press("Routines");
	await reads("[data-routines-page]", "No routines yet");
	await press("Build it by hand");
	await press("In", "[role=dialog]");
	await press("Shop / Backend");
	await fill("Name", "Link check");
	await fill("What it does", "Open every link and list the dead ones.");
	await press("Starts", "[role=dialog]");
	await press("Every so often");
	await fill("Minutes between two", "30");

	await open().wait(
		String.raw`/Next: in \d+ min, \d\d:\d\d, \d\d:\d\d/.test(document.querySelector("[role=dialog]").innerText)`,
	);

	await press("Starts", "[role=dialog]");
	await press("Only when I start it");
	await fill("Only if this prints something", "echo two");
	await reads("[role=dialog]", "Only when it prints something new");
	await browser.screenshot(join(SHOTS, "by-hand.png"));
	await press("Turn on", "[role=dialog]");

	await reads("[data-routine-page]", "Routine in Backend. Runs as");
	await reads("[data-routine-page]", "Only when someone starts it");
	await press("Run now");
	await reads("[data-routine-run-state=done]", "Two links are dead.");
	await reads("[data-routine-check]", "echo two");
	await reads("[data-routine-checked=go]", "Started a run at");

	await browser.click("[data-routine-switch]");
	await reads("[data-routine-page] header", "Off");
	await browser.click("[data-routine-memory]");
	await reads("[data-routine-page]", "Nothing noted yet.");

	await press("Edit", "[data-routine-page] header ~ div");
	await fill("Name", "Dead links");
	await press("Save", "[role=dialog]");
	await reads("[data-routine-page] h1", "Dead links");
	await reads("[data-routine-page] header", "Off");

	await press("Routines");
	await reads("[data-routine-row]", "Two links are dead.");
	await press("Off", "[data-routines-page]");
	await reads("[data-routine-row]", "Dead links");
	await press("Running", "[data-routines-page]");
	await reads("[data-routines-page]", "None right now.");
	clean();
});

it("has a routine start after another one", { skip: BROWSER_SKIP }, async () => {
	const { browser } = await at(["Done."]);

	const make = async (name: string, starts?: string): Promise<void> => {
		await press("Routines");
		await press("Build it by hand");
		await press("In", "[role=dialog]");
		await press("Shop / Backend");
		await fill("Name", name);
		await fill("What it does", "Look.");

		if (starts !== undefined) {
			await press("Starts", "[role=dialog]");
			await press(starts);
		}
	};

	await make("Link check");
	await press("Turn on", "[role=dialog]");
	await reads("[data-routine-page] h1", "Link check");

	await make("Tell the team", "When another routine ends");
	await press("How it ends", "[role=dialog]");
	await press("Failed");
	await browser.screenshot(join(SHOTS, "after-another.png"));
	await press("Turn on", "[role=dialog]");
	await reads("[data-routine-page] h1", "Tell the team");
	await reads("[data-routine-page]", "When Link check fails");
	clean();
});

it("says what a routine needs before there is a place for one", { skip: BROWSER_SKIP }, async () => {
	page = await openPage({ plugins: [ROOT, TEST_MODEL_PROVIDER], as: owner, viewport: DESKTOP }, context);
	await page.open("/?app=pi.coding.app");
	await press("Routines");
	await reads("[data-routines-page]", "make one first");
});

it("has an agent draft a routine, and turns on what the person made of it", { skip: BROWSER_SKIP }, async () => {
	const draft = {
		name: "Release check",
		prompt: "Look for a new release.",
		when: { kind: "weekly", days: ["mon"], at: "08:30" },
		needs: "It asks npm.",
		level: "commands",
		bans: ["git push"],
	};

	const { browser } = await at([script("desk__draft", draft), "Turn it on when it looks right."]);
	await press("Routines");
	await browser.wait(`document.querySelector("[data-routine-ask] textarea")`);
	await browser.click("[data-routine-ask] textarea");
	await browser.call("Input.insertText", { text: "Check for releases every Monday" });
	await press("Draft it");

	await reads("[data-routine-draft]", "Mondays at 08:30");
	await reads("[data-routine-asks=commands]", "git push");
	await reads("body", "Draft a routine for this: Check for releases every Monday");
	await press("Edit", "[data-routine-draft]");
	await fill("Time", "09:15");
	await press("Back", "[data-routine-draft]");
	await reads("[data-routine-draft]", "Mondays at 09:15");
	await press("Turn on", "[data-routine-draft]");

	await press("Routines");
	await reads("[data-routine-row='Release check']", "Mondays at 09:15");
	await browser.wait(`document.querySelector("[data-routine-row] [role=switch][aria-checked=true]")`);
	clean();
});

it("says why a routine paused itself and tries again", { skip: BROWSER_SKIP }, async () => {
	await at([script("rules__finish", { result: "failed", note: "npm didn't answer" }), "Sorry."]);
	await press("Routines");
	await press("Build it by hand");
	await fill("Name", "Release check");
	await fill("What it does", "Look for a new release.");
	await fill("Failures in a row before it pauses", "1");
	await press("Turn on", "[role=dialog]");
	await press("Run now");
	await reads("[data-routine-banner=failures]", "Its last run failed");
	await reads("[data-routine-run-state=failed]", "npm didn't answer");
	await reads("[data-routines-waiting]", "1");
	await press("Try again");
	await gone("[data-routine-banner]");
	await reads("[data-routine-page] header", "On");
	await gone("[data-routines-waiting]");
	clean();
});

it("shows when a session wakes up, and lets a person change it", { skip: BROWSER_SKIP }, async () => {
	await at([script("wake_up__later", { minutes: 5, text: "See if the build passed" }), "I'll look again then."]);
	await say("Check the build in five minutes.");
	await reads("[data-wake-line]", "See if the build passed");
	await reads("[data-wake-line]", "in 5 min");
	await press("+10 min", "[data-wake-line]");
	await reads("[data-wake-line]", "in 15 min");
	await press("Stop", "[data-wake-line]");
	await gone("[data-wake-line]");
	clean();
});
