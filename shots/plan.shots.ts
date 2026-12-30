import { it } from "node:test";
import { BACKGROUND_CONTEXT as context, participant } from "@earendil-works/pi-roam/v1";
import { makeThing, Things } from "@earendil-works/pi-roam/v1/server";
import { person, targetPath } from "@earendil-works/pi-roam/v1/testing";
import { type NewStep, PlanKind } from "../plugins/plan/contract.ts";
import { homeWith, PHONE, type Stage, script, stage, WINDOW } from "./stage.ts";

const TALL = { ...WINDOW, height: 880 };

const STEPS: readonly NewStep[] = [
	{ id: "read", title: "Read how the shop keeps accounts" },
	{ id: "table", title: "Add the sessions table", doneWhen: "The migration runs both ways", after: ["read"] },
	{
		id: "page",
		title: "Build the sign-in page",
		doneWhen: "Signing in, a wrong password and a locked account each have a test",
		after: ["table"],
	},
	{
		id: "key",
		title: "Create the key for the mail service",
		detail: "In its console, under API keys. Save it as MAIL_KEY in the project’s secrets.",
		yours: true,
	},
	{ id: "mail", title: "Send the reset mail", after: ["page", "key"] },
	{ id: "open", title: "Open the pull request", after: ["mail"] },
];

const MADE = script(
	call("make", { title: "Add a sign-in page", steps: STEPS }),
	call("step", { step: "read", status: "done", note: "One accounts table, no sessions yet" }),
	call("step", { step: "table", status: "doing" }),
	call("step", { step: "table", status: "done", note: "Runs both ways" }),
	call("step", { step: "page", status: "doing", note: "The form works, errors are next" }),
);

const WAITS = "The table is in and the form works. I need the mail key before I can send the reset mail.";

async function planned(at: Stage, more: readonly string[] = []): Promise<void> {
	const { session, open } = await homeWith(at, "Storefront", [MADE, WAITS, ...more]);
	await open(await session("Sign-in page"));
	await at.say("Add a sign-in page to the shop, with a password reset by mail.", WAITS);
	await at.press("[data-plan-line] button");
	await at.reads("2 of 6 done", "[data-plan]");
}

it("a plan beside the chat, a note, a step in the Inbox and the end", async (t) => {
	const at = await stage(t, "plan", { viewport: TALL });
	const { shot, press, type, reads, say } = at;

	await planned(at, [
		"Good, I keep the old form around.",
		script(
			call("change", {
				why: "The shop already sends mail through a queue.",
				add: [{ id: "queue", title: "Put the reset mail on the queue", after: ["page"] }],
			}),
			...["page", "queue", "mail", "open"].map((step) => call("step", { step, status: "done", note: NOTES[step] })),
		),
		"The sign-in page is up for review.",
	]);

	await shot("plan");
	await press('[data-plan-step="page"] [aria-expanded]');
	await type('[data-plan-step="page"] [data-plan-note]', "Keep the old form behind a flag until Monday");
	await shot("note");
	await press('[data-plan-step="page"] [data-plan-note-add]');
	await press('[data-plan-step="page"] [aria-expanded]');
	await press('[data-plan-step="key"] [data-plan-done]');
	await reads("You did", "[data-plan-answered=true]");
	await reads("3 of 6 done", "[data-plan]");
	await reads("Good, I keep the old form around.");
	await say("Finish it.", "The sign-in page is up for review.");
	await reads("Finished", "[data-plan-card]");
	await shot("finished");
});

it("my step in the Inbox", async (t) => {
	const at = await stage(t, "plan");
	const { browser, shot, type } = at;
	await planned(at);

	await browser.evaluate(
		`[...document.querySelectorAll("a, button")].find((e) => /^inbox/i.test(e.ariaLabel ?? "")).click()`,
	);

	const row = `[...document.querySelectorAll("a, button")].find((e) => e.textContent.includes("Create the key"))`;
	await browser.wait(`document.body.innerText.includes("Waiting for me") && ${row}`);
	await browser.evaluate(`${row}.click()`);
	await type("[data-plan-said]", "Saved as MAIL_KEY, for staging too");
	await shot("inbox");
});

it("a plan on a phone", async (t) => {
	const at = await stage(t, "plan");
	await planned(at);
	await at.size(PHONE);
	await at.browser.colorScheme("dark");
	await at.shot("phone");
});

const PLUGINS = ["adhd", "annotate", "ask", "coordinator", "gateway", "pets", "plan", "repos", "themes"];
const SLOW = ["browser", "guard", "places", "routines"];
const LATER = ["titles", "tree", "web"];

const MOVE: readonly NewStep[] = [
	{ id: "read", title: "Read what changed in 1.13" },
	{ id: "update", title: "Update each plugin", after: ["read"] },
	{ id: "review", title: "Look over the changes", after: ["update"], review: true },
	{ id: "open", title: "Open the pull requests", after: ["review"] },
];

const SAYS: Readonly<Record<string, string>> = {
	browser: "Fixing 2 tests",
	guard: "Running the tests",
	places: "Reading the changes",
	routines: "Reading the changes",
	"your note": "Adding a check for the version",
};

const DONE = "Its tests pass on 1.13.";

/**
 * What the main agent answers: it makes the plan, then runs `code`. Its subagents get the same answers: each then says
 * of every part what `notes` has, and one that has bash takes a while.
 */
function scripted(
	code: string,
	{ notes, status, end }: { notes: Readonly<Record<string, string>>; status: "doing" | "stuck"; end: string },
): readonly string[] {
	const opening = `const has = (use) => { try { use(); return true; } catch { return false; } };
if (!has(() => tools.pedroklein__plan__plan__run)) {
	await Promise.allSettled(Object.entries(${JSON.stringify(notes)}).map(async ([part, note]) =>
		tools.pedroklein__plan__plan__step({ step: "update", part, status: "${status}", note })));
	await (async () => tools.bash({ command: "sleep 14" }))().catch(() => undefined);
	return;
}
${call("make", { title: "Move the plugins to Roam 1.13", steps: MOVE })}
${call("step", { step: "read", status: "done", note: "3 changes concern the plugins" })}`;

	return [script(opening), script(code), end];
}

/** The script of the pictures; `also` goes into each part's call. */
const work = (also = ""): string => `const plugins = [
	"${PLUGINS.join('", "')}",
	"${[...SLOW, ...LATER].join('", "')}",
];
const run = (args) => tools.pedroklein__plan__plan__run(args);
const wait = (args) => tools.pedroklein__plan__plan__wait(args);

await Promise.all(plugins.map((name) =>
	run({ step: "update", part: name, task: \`Move \${name} to 1.13\`${also} })));

let answer = await wait({ step: "review", show:
	"All 16 plugins pass their tests on 1.13. " +
	"Browser and Guard needed real changes, the others only a new version number." });

while (!answer.go) {
	await run({ step: "update", part: "your note",
		task: \`Change this: \${answer.said}\` });
	answer = await wait({ step: "review", show: "Guard works on 1.12 and 1.13." });
}`;

const QUICK = `, tools: ["codemode", "pedroklein__plan__plan"]`;
const ASKING = "Move all 16 plugins to Roam 1.13. Show me before you open the pull requests.";

it("a plan that a script runs", async (t) => {
	const at = await stage(t, "plan", { viewport: TALL });
	const { shot, press, type, reads, browser } = at;
	const code = work(`, ...(${JSON.stringify(SLOW)}.includes(name) ? {} : { ${QUICK.slice(2)} })`);
	const { session, open } = await homeWith(at, "Plugins", scripted(code, { notes: SAYS, status: "doing", end: DONE }));
	await open(await session("Move to Roam 1.13"));
	await browser.wait(`document.querySelector('[contenteditable="true"]')`);
	await browser.type('[contenteditable="true"]', ASKING);
	await browser.click('button[aria-label="Send"]');
	await press("[data-plan-line] button");
	await reads("9 of 16 done, 4 at work, 3 to go", "[data-plan]");
	await shot("script");
	await reads("If you go on: Open the pull requests", "[data-plan-review]");
	await type("[data-plan-change]", "Keep Guard working on 1.12 too.");
	await shot("script-review");
	await press("[data-plan-back]");
	await reads("Round 2, 1 at work", "[data-plan]");
	await reads("Adding a check", "[data-plan]");
	await shot("script-again");
	await at.size(PHONE);
	await reads("Guard works on 1.12", "[data-plan-review]");
	await shot("script-phone");
});

it("a plan whose script stopped", async (t) => {
	const at = await stage(t, "plan", { viewport: TALL });
	const { shot, press, reads, say } = at;
	const notes = { browser: "2 tests still fail after 3 tries", places: "The new version needs a newer Node" };
	const end = "14 plugins are done. Browser and Places failed, so the script stopped. The 14 stay done.";
	const { session, open } = await homeWith(at, "Plugins", scripted(work(QUICK), { notes, status: "stuck", end }));
	await open(await session("Move to Roam 1.13"));
	await say(ASKING, end);
	await press("[data-plan-line] button");
	await reads("14 of 16 done, 2 failed", "[data-plan]");
	await shot("script-stopped");
	await press("[data-plan-script]");
	await shot("script-code");
});

it("a plan that several sessions share", async (t) => {
	const at = await stage(t, "plan", { viewport: { ...WINDOW, height: 640 } });
	const { page, pi, press, reads, shot } = at;
	const plan = `const plan = (await tools.pi__things__workspace__things({ kind: "pedroklein__plan__plan" })).at(-1).thing;`;

	const { home } = await homeWith(at, "Storefront", [
		script(
			`${plan} await tools.pedroklein__plan__plan__step({ plan, step: "checkout", status: "doing" });`,
			call("make", {
				title: "Move checkout",
				steps: ["Move the cart", "Move the payment form", "Compare both on staging"].map((title, nth) => ({
					id: String(nth),
					title,
				})),
			}),
			call("step", { step: "0", status: "done" }),
			call("step", { step: "1", status: "doing" }),
		),
		"The cart has moved.",
	]);

	const ben = await person(page.server, { name: "Ben", in: [home], role: participant }, context);

	const steps: NewStep[] = [
		{ id: "checkout", title: "Move checkout to the new shop" },
		{ id: "search", title: "Move search" },
		{ id: "mails", title: "Rewrite the order mails" },
		{ id: "date", title: "Pick the launch date", who: ben.person },
		{ id: "launch", title: "Send all customers to the new shop", after: ["checkout", "search", "mails", "date"] },
	];

	const shared = await page.server.host.root(async (ctx) => {
		const by = { kind: "person", person: page.as.person } as const;
		const made = { workspace: home, name: "Launch the new shop", input: { steps }, by };

		return (await makeThing(await ctx.get(Things, {}), PlanKind, made, ctx)).thing;
	}, context);

	const path = targetPath([pi, home], { kind: "thing", workspace: home, thing: shared });
	await page.open(path);
	await press('[data-plan-start="checkout"]');
	await reads("The cart has moved.");
	await page.open(path);
	await reads("1 of 3", '[data-plan-step="checkout"]');
	await shot("shared");
});

const NOTES: Readonly<Record<string, string>> = {
	page: "All three cases have a test",
	queue: "Retries twice, then gives up",
	mail: "Arrived on staging",
	open: "Ready for review",
};

function call(tool: string, args: object): string {
	return `await tools.pedroklein__plan__plan__${tool}(${JSON.stringify(args)});`;
}

const DRAWN = script(
	call("make", {
		title: "Add a page to the shop",
		steps: [
			{ id: "draw", title: "Draw it" },
			{ id: "pick", title: "Pick one", after: ["draw"], yours: true },
			{ id: "build", title: "Build it", after: ["pick"] },
			{ id: "compare", title: "Compare it with the drawing", after: ["build"] },
			{ id: "docs", title: "Write it down", after: ["compare"] },
		],
	}),
	...["draw", "pick", "build", "compare", "docs"].map((step) =>
		call("step", { step, status: "done", note: "It is in" }),
	),
);

it("the templates, and keeping a finished plan as one", async (t) => {
	const at = await stage(t, "plan", { viewport: TALL });
	const end = "The page is in the shop.";
	const { session, open } = await homeWith(at, "Storefront", [DRAWN, end]);
	await open(await session("Page for gifts"));
	await at.say("Add a page for gifts.", end);
	await at.press("[data-plan-line] button");
	await at.reads("Keep its steps for the next time?", "[data-plan-save]");
	await at.shot("save");
	await at.press("[data-plan-save] button");
	await at.press("[data-plan-save] a");
	await at.reads("Same change in many files", "[data-plan-templates]");
	await at.press('[data-plan-template="Review a big change"] [data-plan-template-use]');
	await at.type("[data-plan-template-about]", "Pull request 104");
	await at.shot("templates");
	await at.size(PHONE);
	await at.shot("templates-phone");
});

const SIDES = {
	"Does it work": "Trying the page with an empty cart",
	"Is it safe": "Reading how the card number travels",
	"Can it be less": "Comparing with the page for books",
};

const FOLLOWING = `const has = (use) => { try { use(); return true; } catch { return false; } };
if (!has(() => tools.pedroklein__plan__plan__follow)) {
	const said = await Promise.allSettled(Object.entries(${JSON.stringify(SIDES)}).map(async ([part, note]) =>
		tools.pedroklein__plan__plan__step({ step: "look", part, status: "doing", note })));
	if (said.some(({ status }) => status === "fulfilled")) await tools.bash({ command: "sleep 12" });
	return;
}
${call("follow", { template: "Review a big change", name: "Pull request 104", about: "Pull request 104" })}`;

it("a big review that follows a template", async (t) => {
	const at = await stage(t, "plan", { viewport: TALL });
	const end = "27 files, all in the page for gifts.";
	const { session, open } = await homeWith(at, "Storefront", [script(FOLLOWING), end]);
	await open(await session("Page for gifts"));
	await at.browser.wait(`document.querySelector('[contenteditable="true"]')`);

	await at.browser.type(
		'[contenteditable="true"]',
		"Follow the plan template “Review a big change” for: pull request 104",
	);

	await at.browser.click('button[aria-label="Send"]');
	await at.press("[data-plan-line] button");
	await at.reads("Reading how the card number travels", "[data-plan]");
	await at.shot("follow");
});
