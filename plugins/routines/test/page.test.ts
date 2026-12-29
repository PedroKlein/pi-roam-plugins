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
const PARTS = fileURLToPath(new URL("../../../testing/routine-parts/", import.meta.url));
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
	page = await openPage(
		{ plugins: [ROOT, PARTS, TEST_MODEL_PROVIDER, TEST_PLACES], as: owner, viewport: DESKTOP },
		context,
	);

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

/** Picks the folder `label`, which then reads `shown`. The list may show a folder before it takes a press for it. */
async function pickFolder(label: string, shown: string): Promise<void> {
	const row = `document.querySelector("[role=dialog] [data-routine-at]")`;
	await open().wait(`${row}?.querySelector("button")`);
	await open().evaluate(`${row}.querySelector("button").click()`);

	await open().wait(
		`${row}?.innerText.includes(${JSON.stringify(shown)}) || ([...document.querySelectorAll("[role=option]")].find((e) => e.checkVisibility() && e.innerText.trim().startsWith(${JSON.stringify(label)}))?.click(), false)`,
	);
}

/** Replaces what the field called `label` holds. */
async function fill(label: string, text: string): Promise<void> {
	const field = `[...document.querySelectorAll("label")].find((e) => e.innerText === ${JSON.stringify(label)})?.control`;
	await open().wait(field);
	await open().evaluate(`(${field}.focus(), ${field}.select())`);
	await open().call("Input.insertText", { text });
}

/** Presses the switch of the row that starts with `label`. */
async function turn(label: string): Promise<void> {
	await open().evaluate(
		`[...document.querySelectorAll("[role=dialog] [role=switch]")].find((e) => { let row = e; while (row.innerText.trim() === "") row = row.parentElement; return row.innerText.trim().startsWith(${JSON.stringify(label)}); }).click()`,
	);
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
	await press("Add a start", "[role=dialog]");
	await press("Starts", "[role=dialog]");
	await press("Every so often");
	await fill("Minutes between two", "30");

	await open().wait(
		String.raw`/Next: in \d+ min, \d\d:\d\d, \d\d:\d\d/.test(document.querySelector("[role=dialog]").innerText)`,
	);

	await browser.click('[data-routine-start] button[aria-label="Remove"]');
	await reads("[data-routine-starts]", "Only when someone starts it");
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
			await press("Add a start", "[role=dialog]");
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
	page = await openPage({ plugins: [ROOT, PARTS, TEST_MODEL_PROVIDER], as: owner, viewport: DESKTOP }, context);
	await page.open("/?app=pi.coding.app");
	await press("Routines");
	await reads("[data-routines-page]", "make one first");
});

it("has an agent draft a routine, and turns on what the person made of it", { skip: BROWSER_SKIP }, async () => {
	const draft = {
		name: "Release check",
		prompt: "Look for a new release.",
		starts: [{ kind: "weekly", days: ["mon"], at: "08:30" }],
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

it("makes a routine of a template with its blanks filled in", { skip: BROWSER_SKIP }, async () => {
	const { browser } = await at(["Nothing was merged."]);
	await press("Routines");
	await press("Templates");
	await reads("[data-routine-template='Back up a folder']", "Asks for: Folder to copy, Where to");
	await browser.screenshot(join(SHOTS, "templates.png"));
	await press("Use", "[data-routine-template='Review my pull requests']");
	await reads("[role=dialog]", "Fill in Repository, as owner/name first.");
	await open().wait(`document.querySelector("[data-routine-save]").disabled`);
	await fill("Repository, as owner/name", "acme/shop");
	await reads("[role=dialog] mark", "acme/shop");
	await press("What to report", "[role=dialog]");
	await press("also style");
	await reads("[role=dialog] [data-routine-asks=commands]", "gh pr merge");
	await browser.screenshot(join(SHOTS, "fill-in.png"));
	await press("Turn on", "[role=dialog]");
	await reads("[data-routine-page] h1", "Review my pull requests");
	await reads("[data-routine-page]", "acme/shop");
	await reads("[data-routine-tells=inbox]", "The Inbox, when there is something to say");
	clean();
});

it("asks a template that starts from GitHub for its repository and folder", { skip: BROWSER_SKIP }, async () => {
	const { browser } = await at([]);
	await press("Routines");
	await press("Templates");
	await press("Use", "[data-routine-template='Build an issue']");
	await fill("Repository, as owner/name", "acme/shop");
	await pickFolder("Home", "~ · This device");
	await browser.screenshot(join(SHOTS, "fill-in-folder.png"));
	await press("Turn on", "[role=dialog]");
	await reads("[data-routine-page]", "For each new issue in acme/shop with the label build");
	await reads("[data-routine-page] [data-routine-at]", "~ · This device");
	clean();
});

it("runs a command with what each run asks for, and puts the result in the Inbox", { skip: BROWSER_SKIP }, async () => {
	const { browser } = await at(["Not asked."]);
	await press("Routines");
	await press("Build it by hand");
	await fill("Name", "Look up");
	await press("A command, no model", "[role=dialog]");
	await fill("Command", 'echo "> Looked"; echo "$repo is fine"');
	await press("Add a blank", "[role=dialog]");
	await fill("Name", "Look up");
	await browser.click("[data-routine-blanks] [role=switch]");
	const named = `[...document.querySelectorAll("[data-routine-blanks] input")]`;
	await open().evaluate(`(${named}[0].focus(), ${named}[0].select())`);
	await open().call("Input.insertText", { text: "repo" });
	await fill("Asks for", "Repository");
	await browser.screenshot(join(SHOTS, "command.png"));
	await press("Turn on", "[role=dialog]");

	await reads("[data-routine-page] h1", "Look up");
	await press("Run now");
	await fill("Repository", "acme/api");
	await browser.screenshot(join(SHOTS, "run-now.png"));
	await browser.click("[data-routine-run-with]");
	await reads("[data-routine-run-state=done]", "acme/api is fine");
	await reads("[data-routine-run-state=done]", ", acme/api");
	await reads("[data-routine-printed]", "is fine");
	await browser.screenshot(join(SHOTS, "command-page.png"));

	await open().evaluate(
		`[...document.querySelectorAll("a, button")].find((e) => /^inbox/i.test(e.getAttribute("aria-label") ?? "")).click()`,
	);

	await press("acme/api is fine");
	await reads("[data-routine-result=done]", "Done. Repository: acme/api.");
	await reads("[data-routine-result=done] pre", "> Looked\nacme/api is fine");
	await browser.screenshot(join(SHOTS, "result.png"));
	await browser.click("[data-routine-seen]");
	await gone("[data-routine-seen]");
	clean();
});

it("gives several runs their own copies of the code, and says why one got none", { skip: BROWSER_SKIP }, async () => {
	const { browser } = await at(["Fixed."]);
	await press("Routines");
	await press("Build it by hand");
	await fill("Name", "Fix links");
	await fill("What it does", "Fix the dead links.");
	await press("On the machine", "[role=dialog]");
	await press("Edit files");
	await fill("Runs at the same time", "2");
	await reads("[role=dialog]", "need their own copy of the code");
	await turn("Own copy of the code");
	await browser.screenshot(join(SHOTS, "at-once.png"));
	await press("Turn on", "[role=dialog]");
	await reads("[data-routine-page]", "Up to 2 runs at the same time");
	await press("Run now");
	await reads("[data-routine-run-state=failed]", "is in no git repository");
	await browser.screenshot(join(SHOTS, "at-once-page.png"));
	clean();
});

it("starts from GitHub and from what a command prints", { skip: BROWSER_SKIP }, async () => {
	const { browser } = await at(["Looked."]);
	await press("Routines");
	await press("Build it by hand");
	await fill("Name", "Sort issues");
	await fill("What it does", "Say what kind of issue it is.");
	await press("Add a start", "[role=dialog]");
	await press("Starts", "[role=dialog]");
	await press("Something new on GitHub");
	await press("What is new", "[role=dialog]");
	await press("An issue");
	await fill("Repository", "acme/shop");
	await fill("Only with the label", "agent");
	await browser.screenshot(join(SHOTS, "github.png"));
	await press("Add a start", "[role=dialog]");
	await press("Starts", "[role=dialog] [data-routine-start=weekly]");
	await press("A command prints something new");
	await fill("Command that lists things", "ls scans");
	await browser.screenshot(join(SHOTS, "lines.png"));
	await press("Turn on", "[role=dialog]");
	await reads("[data-routine-page]", "For each new issue in acme/shop with the label agent");
	await reads("[data-routine-page]", 'For each new line of "ls scans", every 5 minutes');
	await browser.screenshot(join(SHOTS, "github-page.png"));
	clean();
});

it("works in a folder a person picks, and in that of its place again", { skip: BROWSER_SKIP }, async () => {
	const { browser } = await at(["Looked."]);
	await press("Routines");
	await press("Build it by hand");
	await fill("Name", "Read papers");
	await fill("What it does", "Read what is new.");
	await reads("[data-routine-at]", "The folder of its place");
	await pickFolder("Home", "~ · This device");
	await browser.screenshot(join(SHOTS, "folder-form.png"));
	await turn("Own copy of the code");
	await press("Turn on", "[role=dialog]");
	await reads("[data-routine-page] [data-routine-at]", "~ · This device");
	await browser.screenshot(join(SHOTS, "folder-page.png"));

	await press("Save as template");
	await reads("[data-routine-template-sheet]", "Read it before you share it");
	const file = await browser.evaluate(`document.querySelector("[role=dialog] textarea").value`);
	const { at: folder, apart } = JSON.parse(String(file)) as { at?: unknown; apart?: boolean };
	assert.deepEqual([folder, apart], [undefined, true]);
	await browser.click("[data-routine-keep]");
	await gone("[data-routine-template-sheet]");

	await press("Edit", "[data-routine-page]");
	await pickFolder("Scratch folder", "The folder of its place");
	await press("Save", "[role=dialog]");
	await open().wait(`document.querySelector("[data-routine-page] [data-routine-at]") === null`);
	clean();
});

it("does several steps, and waits for a person's yes in the Inbox", { skip: BROWSER_SKIP }, async () => {
	const { browser } = await at(["Add a limit to the search page, and a test for it."]);

	/** Replaces what the field number `field` of step `step` holds. */
	const write = async (step: number, field: number, text: string): Promise<void> => {
		const found = `document.querySelectorAll("[data-routine-step]")[${String(step)}]?.querySelectorAll("input, textarea")[${String(field)}]`;
		await browser.wait(found);
		await browser.evaluate(`(${found}.focus(), ${found}.select())`);
		await browser.call("Input.insertText", { text });
	};

	await press("Routines");
	await press("Build it by hand");
	await fill("Name", "Build an issue");
	await press("Several steps", "[role=dialog]");
	await write(0, 0, "Plan");
	await write(0, 1, "Read the issue and write a short plan.");
	await browser.click("[data-routine-add=approval]");
	await write(1, 0, "Is the plan right?");
	await browser.click("[data-routine-add=command]");
	await write(2, 0, "Tests");
	await write(2, 1, "echo 214 tests passed");
	await press("When it isn't good enough", "[data-routine-step=command]");
	await press("Back to Plan");
	await reads("[data-routine-step=command]", "Times at most");
	await browser.screenshot(join(SHOTS, "steps.png"));
	await press("Turn on", "[role=dialog]");

	await reads("[data-routine-page] [data-routine-steps='3']", "Is the plan right?");
	await press("Run now");
	await reads("[data-routine-mark=asks]", "Is the plan right?");
	await browser.screenshot(join(SHOTS, "steps-run.png"));

	await browser.evaluate(
		`[...document.querySelectorAll("a, button")].find((e) => /^inbox/i.test(e.getAttribute("aria-label") ?? "")).click()`,
	);

	await press("Build an issue: Is the plan right?");
	await reads("[data-routine-approve]", "Add a limit to the search page");
	await browser.wait(`document.querySelector("[data-routine-send-back]").disabled`);
	await fill("Comment", "Ten a minute is enough.");
	await browser.wait(`!document.querySelector("[data-routine-send-back]").disabled`);
	await browser.screenshot(join(SHOTS, "approve.png"));
	await browser.click("[data-routine-go-on]");
	await gone("[data-routine-go-on]");

	await press("Routines");
	await press("Build an issue", "[data-routines-page]");
	await reads("[data-routine-run-state=done]", "214 tests passed");
	await press("Steps", "[data-routine-run-state=done]");
	await reads("[data-routine-marks='3']", "Ten a minute is enough.");
	await browser.screenshot(join(SHOTS, "steps-done.png"));
	clean();
});

it("saves a routine as a template without its values, and takes it back in", { skip: BROWSER_SKIP }, async () => {
	const { browser } = await at(["Fine."]);
	const box = `document.querySelector("[role=dialog] textarea")`;

	const paste = async (text: string): Promise<void> => {
		await open().wait(box);
		await open().evaluate(`(${box}.focus(), ${box}.select())`);
		await open().call("Input.insertText", { text });
		await browser.click("[data-routine-import]");
	};

	await press("Routines");
	await press("Templates");
	await press("Import a template");
	await paste('{ "format": "pi-routine/1", "name": "Greet", "when": 3 }');
	await reads("[role=dialog]", "This is no template: ");

	const blanks = [{ key: "who", label: "Whom", value: "Ana", choices: [], ask: false }];
	await paste(JSON.stringify({ format: "pi-routine/1", name: "Greet", prompt: "Say hello to {{who}}.", blanks }));
	await reads("[role=dialog] mark", "Ana");
	await press("Turn on", "[role=dialog]");
	await reads("[data-routine-page] h1", "Greet");

	await press("Save as template");
	await reads("[data-routine-template-sheet]", "Read it before you share it");
	const file = await open().evaluate(`${box}.value`);
	assert.doesNotMatch(String(file), /Ana/);
	await fill("What it is good for", "Says hello.");
	await browser.screenshot(join(SHOTS, "save-template.png"));
	await browser.click("[data-routine-keep]");
	await gone("[data-routine-template-sheet]");

	await press("Routines");
	await press("Templates");
	await reads("[data-routine-template=Greet]", "Says hello.");
	await browser.click("[data-routine-template=Greet] input");
	await open().wait(`document.querySelector("[data-routine-template=Greet] input").checked`);
	await reads("[data-routine-template='Sum up new papers']", "Asks for: Folder, Reader");
	await browser.click('[data-routine-template=Greet] button[aria-label="Remove"]');
	await gone("[data-routine-template=Greet]");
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
