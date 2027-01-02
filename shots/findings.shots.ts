import { execFileSync } from "node:child_process";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { it, type TestContext } from "node:test";
import type { NewFinding } from "../plugins/findings/contract.ts";
import { gitHub } from "../plugins/findings/test/git-hub.ts";
import { folderNamed, homeWith, PHONE, type Stage, script, stage, WINDOW } from "./stage.ts";

const TALL = { ...WINDOW, width: 1440, height: 920 };

const FOUND: readonly NewFinding[] = [
	{
		id: "twice",
		title: "Pressing Pay twice charges twice",
		who: "Anyone on a slow phone",
		breaks: "The card is charged once for each press",
		file: "src/checkout.ts",
		line: 88,
		proof: "checkout › charges once when Pay is pressed twice\nexpected 1 charge, got 2",
		fixes: [
			{ title: "Turn the button off while it pays", lines: 15 },
			{ title: "Also refuse a second charge on the server", about: "Needs a key for each order", lines: 70 },
		],
	},
	{
		id: "empty-cart",
		title: "An old tab pays for an empty cart",
		who: "Shoppers who keep the shop open in two tabs",
		breaks: "They pay for shipping and get nothing",
		file: "src/cart.ts",
		line: 3,
		proof: "cart › refuses to pay when it is empty\nexpected a refusal, got order 1042",
		fixes: [
			{ title: "Read the cart again before paying", about: "One request more for each order", lines: 20 },
			{ title: "Keep all tabs in step", about: "Catches it at once, with a channel between the tabs", lines: 140 },
		],
	},
	{
		id: "readme",
		title: "The README names the old start command",
		who: "Anyone who sets the shop up",
		breaks: "The first command they copy fails",
		file: "README.md",
		line: 12,
		fixes: [{ title: "Name the new one", lines: 1 }],
	},
	left("clock", "A sale ends an hour late when the clocks change", "It happens on two nights a year", 60),
	left("long-name", "A name over 500 letters breaks the label", "The form stops at 80", 25),
	left("two-admins", "Two people edit one price at once", "Only you edit prices", 120),
	left("map", "A small list is never emptied", "One entry for each country", 6),
];

const AGAIN: readonly NewFinding[] = [
	{ ...left("reload", "The button stays off after a reload", "The page starts fresh then", 18), from: "twice" },
	{ ...left("read-twice", "The cart is read twice in one press", "It takes 4 ms", 9), from: "empty-cart" },
	left("zero", "A price of zero shows as free", "Was there before. You sell nothing for zero", 5),
];

const CUTS: readonly NewFinding[] = [
	cut("coupon-kinds", "Three kinds of coupon where one is used", "Only the percent kind is ever made", -62),
	cut("retry", "A retry around a call that never fails", "It only reads memory", -25),
	cut("options", "Options that no caller sets", "Every call passes the defaults", -12),
	{
		...cut("old-api", "The old price format", "Nothing in this repo reads it", -40),
		leave: "The app from May still does",
	},
];

const SAYS = "I read the commit and the code around it. Three findings are worth fixing. I would leave the other four.";
const FIXED = "The three are fixed and the tests pass. The one about the empty cart took more code than I said.";
const LOOKED = "I looked at the fixes once more. I would stop here.";
const CAN_GO = "Three things can go. One looks unused, but the app from May still needs it.";

const REVIEW = script(
	call("start", { title: "Last commit", about: "pay on one page" }),
	call("report", { findings: FOUND }),
);

const FIXES = script(
	call("fixed", { id: "twice", added: 20, removed: 3 }),
	call("fixed", {
		id: "empty-cart",
		added: 67,
		removed: 3,
		note: "Paying from the app goes another way, so it needed the check too",
	}),
	call("fixed", { id: "readme", added: 4, removed: 3 }),
);

const SECOND = script(call("report", { findings: AGAIN, again: true }));

const SIMPLIFY = script(
	call("start", { title: "src/prices", about: "what can go", mode: "cut" }),
	call("report", { findings: CUTS }),
);

it("a review, one finding, the second look and what is kept", async (t) => {
	const at = await reviewed(t, [REVIEW, SAYS, FIXES, FIXED, SECOND, LOOKED]);
	const { press, reads, shot, choose, type } = at;
	await at.say("Review the last commit.", SAYS);
	await reads("7 findings, 3 to fix", "[data-findings-line]");
	await press("[data-findings-line]");
	await reads("About 36 lines", "[data-findings]");
	await shot("findings");
	await shot("card", "[data-findings-card]");
	await press('[data-findings-row="empty-cart"] button');
	await reads("Seen happening", "[data-findings]");
	await shot("one");
	await press("[data-findings-back]");
	await press('[data-findings-row="two-admins"] button');
	await press('[data-findings-option="leave"]');
	await type("[data-findings-why]", "Only I change prices");
	await press("[data-findings-back]");
	await press("[data-findings-go]");
	await reads(FIXED);
	await press("[data-findings-again]");
	await reads(LOOKED);
	await reads("I would stop here", "[data-findings]");
	await shot("second-look");
	await choose("Leave these and finish");
	await reads("Left (7)", "[data-findings]");
	await press("[data-findings] summary");
	await press("[data-findings-repo-link]");

	await type(
		"[data-findings-used-by]",
		"Shoppers on phones, most of them in Brazil. I am the only one who edits prices.",
	);

	await press("[data-findings-save]");
	await shot("repo");
});

it("a review on a phone", async (t) => {
	const at = await reviewed(t, [REVIEW, SAYS]);
	await at.say("Review the last commit.", SAYS);
	await at.press("[data-findings-line]");
	await at.reads("About 36 lines", "[data-findings]");
	await at.size(PHONE);
	await at.reads("4 real, but not worth the code", "[data-findings]");
	await at.browser.colorScheme("dark");
	await at.shot("phone");
});

it("what can go, and the commands", async (t) => {
	const at = await reviewed(t, [SIMPLIFY, CAN_GO]);
	await at.browser.wait(`document.querySelector('[contenteditable="true"]')`);
	await at.browser.type('[contenteditable="true"]', "/");
	await at.reads("second-look");
	await at.shot("commands");

	await at.browser.call("Input.dispatchKeyEvent", {
		type: "keyDown",
		key: "Backspace",
		code: "Backspace",
		windowsVirtualKeyCode: 8,
	});

	await at.say("Find code that can go in src/prices.", CAN_GO);
	await at.press("[data-findings-line]");
	await at.reads("About 99 lines less", "[data-findings]");
	await at.shot("simplify");
});

const inList = (id: string, title: string, leave: string): NewFinding => left(id, title, leave, 5);

it("a review in the Inbox", async (t) => {
	const says = "Nine findings. Three are worth fixing.";

	const more = [
		inList("old-price", "An old price shows for a second", "It is gone at once"),
		inList("tab", "Two tabs", "Rare"),
	];

	const all = script(call("start", { title: "the last commit" }), call("report", { findings: [...FOUND, ...more] }));
	const at = await reviewed(t, [all, says], "Checkout redesign");
	await at.say("Review the last commit.", says);

	await at.browser.evaluate(
		`[...document.querySelectorAll("a, button")].find((e) => /^inbox/i.test(e.ariaLabel ?? "")).click()`,
	);

	const row = `[...document.querySelectorAll("a, button")].find((e) => e.textContent.includes("3 worth fixing"))`;
	await at.browser.wait(row);
	await at.browser.evaluate(`${row}.click()`);
	await at.reads("Fix 3", "[data-findings-inbox]");
	await at.shot("inbox");
});

it("someone else's pull request", async (t) => {
	const gh = gitHub({ mine: false, title: "Show stock in the cart" });
	t.after(gh.close);

	const on = (id: string, title: string, file: string, line: number, say: string) => ({
		id,
		title,
		breaks: say,
		fixes: [{ title: "Change it", lines: 10 }],
		file,
		line,
		say,
	});

	const findings = [
		on(
			"stock",
			"The stock is read once and never again",
			"cart.ts",
			31,
			"The stock is read when the cart opens. If someone else buys the last one, this still says 1 left. Could it be read again at checkout?",
		),
		on(
			"red",
			"Sold out looks like an error",
			"cart.css",
			12,
			"The red makes this look broken. Maybe the grey we use for closed shops?",
		),
		inList("count", "A count over 999 is cut off", "No product has that many"),
		inList("twice", "Two requests for the same product", "The second one is cached"),
		inList("name", "The test name says basket", "Marta uses both words"),
	];

	const says = "I read it and ran its tests. Two things are worth telling Marta. I would leave the other three.";
	const review = script(call("start", { title: "Pull request 141", pull: 141 }), call("report", { findings }));
	const at = await reviewed(t, [review, says]);
	await at.say("Review pull request 141.", says);
	await at.press("[data-findings-line]");
	await at.reads("Post 2 comments", "[data-findings]");
	await at.shot("pull-request");
});

it("the comments on one's own pull request", async (t) => {
	const gh = gitHub({
		mine: true,
		threads: [
			["1", "Should we stop after five tries?"],
			["2", "Can we log which card failed?"],
			["3", "Would a queue be cleaner here?"],
			["4", "Consider a more descriptive name."],
		],
	});

	t.after(gh.close);

	const answer = (comment: string, title: string, about: string, lines: number): NewFinding => ({
		id: `c-${comment}`,
		title,
		breaks: about,
		fixes: [{ title: "Do it", lines }],
		comment,
	});

	const findings = [
		answer("1", "Retries never stop", "Real: a closed card would be tried forever", 6),
		answer("2", "Nobody can see which card failed", "Real, but never log the card. Its order number is enough", 3),
		{
			...answer("3", "Use a queue instead", "", 180),
			breaks: "More to run",
			leave: "It works without one. A queue is about 180 lines",
			say: "It would, but we get about 10 failed payments a day, so I kept it small. Let us move to a queue if that grows.",
		},
		{ ...answer("4", "Rename a helper", "Harder to find", 2), leave: "Used once, two lines below" },
	];

	const says =
		"I put the four in Findings. Two are right and small. One is a question of taste, so I wrote a reply. I would leave the last one.";

	const review = script(call("start", { title: "Pull request 142", pull: 142 }), call("report", { findings }));
	const at = await reviewed(t, [review, says], "Retry failed payments");
	await at.say("Go through the comments on 142.", says);
	await at.press("[data-findings-line]");
	await at.reads("Fix 2, send 1 reply", "[data-findings]");
	await at.shot("comments");
});

async function reviewed(t: TestContext, answers: readonly string[], name = "Pay on one page"): Promise<Stage> {
	const folder = await folderNamed(t, "shop");
	const git = (...args: readonly string[]) => execFileSync("git", args, { cwd: folder });
	git("init", "-q");
	git("remote", "add", "origin", "https://github.com/ana/shop.git");
	await mkdir(join(folder, "src"));
	await writeFile(join(folder, "src/cart.ts"), "export const cart = [];\n\nexport const pay = () => cart;\n");
	const at = await stage(t, "findings", { viewport: TALL });
	const { session, open } = await homeWith(at, "Shop", answers, folder);
	await open(await session(name));

	return at;
}

function left(id: string, title: string, leave: string, lines: number): NewFinding {
	return { id, title, breaks: leave, leave, fixes: [{ title: "Handle it", lines }] };
}

function cut(id: string, title: string, breaks: string, lines: number): NewFinding {
	return { id, title, breaks, fixes: [{ title: "Remove it", lines }] };
}

function call(tool: string, args: object): string {
	return `await tools.pedroklein__findings__review__${tool}(${JSON.stringify(args)});`;
}
