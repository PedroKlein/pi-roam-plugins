import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { it, type TestContext } from "node:test";
import { setTimeout } from "node:timers/promises";
import {
	type Ctx,
	BACKGROUND_CONTEXT as context,
	idOf,
	type SessionId,
	ThingsList,
	until,
	type WorkspaceId,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import { AgentKind } from "@earendil-works/pi-roam/v1/sessions";
import { callAnswer, within } from "@earendil-works/pi-roam/v1/testing";
import { type Ask, Desk, type Kept, SideChats } from "../plugins/adhd/contract.ts";
import { folderNamed, homeWith, modelIn, PHONE, pluginFolder, type Stage, script, stage } from "./stage.ts";

const VIEW = { width: 1360, height: 840, phone: false } as const;

const ASKED = "Move the login sessions out of memory. A restart logs everyone out.";
const PLANNED = "I'll keep them in Postgres, in a table with an expiry, and read them through a small store.";

const ANSWERS = [
	callAnswer("read", { path: "session.ts" }),
	"You already run Postgres, and this shop gets about 40 requests a second. One indexed read is far below its limit. " +
		"Redis would be faster, but it is one more service to run and back up.",
	"Still fine at 400 a second. The first thing to feel it would be the cleanup of expired rows, so index the expiry " +
		"column.",
];

const SUMMARY =
	"Postgres stays: it already runs, and an indexed read is far below its limit at 400 requests a second. Still open: " +
	"an index on `sessions.expires_at`, since deleting expired rows is the first thing to get slow.";

const BRIEF = `Index the expiry of login sessions

Login sessions move from memory to the Postgres table \`sessions\`. Expired rows are deleted every hour by \`expires_at\`, which has no index, so the delete reads the whole table.

Add an index on \`sessions.expires_at\` in a migration of its own, and show with EXPLAIN that the delete uses it.`;

const KEPT = [
	["message", "Write ADRs for the session table and the expiry."],
	["message", "Check the login flow on staging with an expired cookie."],
	["message", "Compare the new table with what Rui proposed in March."],
	["message", "Update the deploy notes."],
	["note", "400 requests a second is fine. Index the expiry column first."],
	["note", "Ask Rui who owns the staging database"],
] as const;

interface Shop {
	readonly home: WorkspaceId;
	readonly session: SessionId;
}

/** A shop's session whose agent runs its tests for as long as the pictures take. The next model gives `answers`. */
async function shop(t: TestContext, at: Stage, test = "sleep 90\n", answers = ANSWERS): Promise<Shop> {
	const folder = await folderNamed(t, "webshop");
	await writeFile(join(folder, "session.ts"), "export const sessions = new Map<string, Session>();\n");
	await writeFile(join(folder, "test.sh"), test);

	const run = callAnswer("bash", { command: "sh test.sh sessions" });

	const { home, session: make, open } = await homeWith(at, "Shop", [PLANNED, run, "All pass."], folder);

	const session = await make("Login sessions");
	await open(session);
	await at.say(ASKED, PLANNED);
	await at.say("Go ahead.", "test.sh");

	await answerWith(at, home, session, answers);

	return { home, session };
}

/** Moves `session` to a model that gives `answers`, for every conversation from its start. */
async function answerWith(at: Stage, home: WorkspaceId, session: SessionId, answers: readonly string[]): Promise<void> {
	const model = await modelIn(at.page, home, answers);

	await (await at.page.server.client(at.page.as, context)).root(async (ctx) => {
		const { list } = await ctx.get(ThingsList, { workspace: session, kind: AgentKind.name, from: "" });
		const [row] = (await until(list, ({ rows }) => rows.length > 0, within("the session's agent", ctx))).rows;
		const thing = must(row === undefined ? undefined : idOf(AgentKind, row));
		const agent = withTicks(await ctx.get(AgentKind.contract, { workspace: session, thing }), "configure");
		const conversation = must(await until(must(agent).main, (main) => main !== null, ctx));
		await must(agent).setModel({ conversation, model }, ctx);
	}, context);

	await setTimeout(2000);
}

function must<T>(value: T | null | undefined): T {
	if (value === null || value === undefined) {
		throw new Error("Ana can't do this");
	}

	return value;
}

/** Asks `question` in a side chat, as Ana, and waits for its answer. */
async function ask({ page }: Stage, session: SessionId, to: Ask["to"], question: string) {
	return (await page.server.client(page.as, context)).root(async (ctx) => {
		const chats = must(withTicks(await ctx.get(SideChats, { session }), "send"));
		const how = { whenBusy: "followUp", requestId: crypto.randomUUID() } as const;
		const { conversation } = await chats.ask({ to, parts: [question], ...how }, ctx);

		await until(
			chats.chats,
			(all) => all.some((each) => each.conversation === conversation && (each.answeredAt ?? 0) >= each.askedAt),
			within("the side chat's answer", ctx),
		);

		return conversation;
	}, context);
}

async function askedTwice(at: Stage, session: SessionId): Promise<void> {
	const conversation = await ask(at, session, { startWith: "chat" }, "Why Postgres and not Redis?");
	await ask(at, session, { conversation }, "What if we grow ten times?");
}

const LAST = "[data-side-chat] [data-transcript-answer]:last-of-type";

async function pressLast({ browser }: Stage, button: string): Promise<void> {
	await browser.evaluate(`[...document.querySelectorAll("${LAST} [${button}], [${button}]")].at(-1).click()`);
}

it("a side chat, its answer in the chat and as a session", async (t) => {
	const at = await stage(t, "adhd", { viewport: VIEW });
	const { home, session } = await shop(t, at);
	await askedTwice(at, session);
	await at.press("[data-side-line] button");
	await at.reads("Still fine at 400", "[data-side-chat]");
	await at.shot("side");

	await pressLast(at, "data-side-use");
	await at.reads("From a side chat:");
	await at.browser.call("Input.insertText", { text: "Do this too, in the same migration." });
	await at.shot("use");

	await at.browser.call("Input.insertText", { text: " " });
	await answerWith(at, home, session, [SUMMARY]);
	await at.press("[data-side-summary]");
	await at.reads("Postgres stays");
	await at.shot("summary");

	await answerWith(at, home, session, [BRIEF]);
	await pressLast(at, "data-side-start");
	await at.press("[data-side-brief=ready]");
	await at.shot("session");
});

it("a new side chat, from selected text", async (t) => {
	const at = await stage(t, "adhd", { viewport: VIEW });
	await shop(t, at);

	const { left, right, y } = await at.browser.evaluate<{ left: number; right: number; y: number }>(`(() => {
		const answer = document.createTreeWalker(document.querySelector("[data-transcript-answer] p"), NodeFilter.SHOW_TEXT);
		while (!answer.nextNode().data.includes("a table"));
		const words = document.createRange();
		const from = answer.currentNode.data.indexOf("a table");
		words.setStart(answer.currentNode, from);
		words.setEnd(answer.currentNode, from + "a table with an expiry".length);
		const { left, right, top, height } = words.getBoundingClientRect();
		return { left, right, y: top + height / 2 };
	})()`);

	for (const [type, x] of [
		["mousePressed", left],
		["mouseMoved", right],
		["mouseReleased", right],
	] as const) {
		await at.browser.call("Input.dispatchMouseEvent", { type, x, y, button: "left", buttons: 1, clickCount: 1 });
	}

	await at.reads("Ask on the side");
	await at.shot("select");
	await at.press("[data-side-ask]");
	await at.reads("> a table with an expiry", "[data-side-chat]");
	await at.shot("new");
});

it("messages for later and notes", async (t) => {
	const at = await stage(t, "adhd", { viewport: VIEW });
	const { session } = await shop(t, at, "sleep 14\n");

	await onDesk(at, async (desk, ctx) => {
		for (const [drawer, text] of KEPT) {
			await desk.keep({ id: text, drawer, parts: [text], from: from(session) }, ctx);
		}
	});

	await at.reads("Write ADRs", "[data-later-strip]");
	await at.shot("later");
	await at.press("[data-later-all]");
	await at.reads("Update the deploy notes.", "[data-notes]");
	await at.shot("notes");
	await at.press('[aria-label^="Close"]');
	await at.reads("Pi is done.", "[data-later-strip]");
	await at.shot("done");
	await at.press('[aria-label="Minimize"]');
	await at.reads("Pi is done", "[data-later-line]");
	await at.shot("line");
});

const DESK: readonly (readonly [Kept["drawer"], string, boolean])[] = [
	["remember", "Read how others split long agent sessions", false],
	["remember", "The router's password is on its back", false],
	["remember", "Order beans before the 5th", false],
	["remember", "Try the search idea with the small model", false],
	["remember", "Rui prefers a call over a long message", false],
	["remember", "400 requests a second is fine for one Postgres", true],
	["remember", "The VPN needs the token first, then the password", false],
	["todo", "Renew the certificate of the home server", false],
	["todo", "Move the backups to the new disk", false],
	["todo", "Update the deploy notes with the new migration step", true],
	["todo", "Ask Rui who owns the staging database", true],
	["todo", "Answer the review of the search page", false],
	["todo", "Compare the two backup disks", false],
	["todo", "Pay the domain", false],
	["message", "Write ADRs for the session table and the expiry.", true],
	["message", "Check the login flow on staging with an expired cookie.", true],
	["note", "Index the expiry column first.", true],
	["unsorted", "hmm bananas?", false],
];

const BACKUPS = [
	{ id: "format", text: "Format the disk", done: true },
	{ id: "copy", text: "Copy last month and compare", done: false },
	{ id: "point", text: "Point the job at it", done: false },
];

/** Fills Ana's desk with DESK. */
async function fill(at: Stage, session: SessionId): Promise<void> {
	await onDesk(at, async (desk, ctx) => {
		for (const [drawer, text, isHere] of DESK) {
			await desk.keep({ id: text, drawer, parts: [text], from: isHere ? from(session) : null }, ctx);
		}

		await desk.focus({ id: "Ask Rui who owns the staging database" }, ctx);
		await desk.plan({ id: "Move the backups to the new disk", steps: BACKUPS }, ctx);
		await desk.move({ id: "Answer the review of the search page", drawer: "todo", day: inDays(1) }, ctx);
		await desk.move({ id: "Compare the two backup disks", drawer: "todo", day: inDays(3) }, ctx);
		await desk.finish({ id: "Pay the domain", done: true }, ctx);
	});
}

function inDays(count: number): string {
	return new Date(Date.now() + count * 24 * 3_600_000).toISOString().slice(0, 10);
}

function from(session: SessionId) {
	return { session, name: "Login sessions", place: "Shop" };
}

async function onDesk({ page }: Stage, act: (desk: Awaited<ReturnType<typeof deskIn>>, ctx: Ctx) => Promise<void>) {
	await (await page.server.client(page.as, context)).root(async (ctx) => act(await deskIn(ctx), ctx), context);
}

async function deskIn(ctx: Ctx) {
	return ctx.get(Desk, {});
}

it("the Desk, with small steps", async (t) => {
	const at = await stage(t, "adhd", { viewport: { ...VIEW, height: 960 } });
	const { session } = await shop(t, at);
	await fill(at, session);
	await at.reads("5", "[data-desk-row]");
	await at.press("[data-desk-row]");
	await at.reads("Ask Rui", "[data-now]");
	await setTimeout(500);
	await at.shot("desk");

	await onDesk(at, async (desk, ctx) => {
		await desk.focus({ id: "Move the backups to the new disk" }, ctx);
	});

	await at.reads("Point the job at it", "[data-now]");
	await setTimeout(500);
	await at.shot("steps");
});

it("the Desk on a phone", async (t) => {
	const at = await stage(t, "adhd", { viewport: PHONE });
	await at.browser.colorScheme("dark");
	const { session } = await shop(t, at);
	await fill(at, session);
	await at.browser.evaluate(`history.pushState(null, "", location.pathname + "?modal=pedroklein.adhd.desk")`);
	await at.browser.evaluate(`dispatchEvent(new PopStateEvent("popstate"))`);
	await at.reads("Ask Rui", "[data-now]");
	await setTimeout(500);
	await at.shot("desk-phone");
});

it("something written down from anywhere", async (t) => {
	const at = await stage(t, "adhd", { viewport: VIEW });
	const { home, session } = await shop(t, at);
	await answerWith(at, home, session, [`TODO ${inDays(3)}`]);
	const key = { key: "k", code: "KeyK", windowsVirtualKeyCode: 75, modifiers: 3 };
	await at.browser.call("Input.dispatchKeyEvent", { type: "keyDown", ...key });
	await at.browser.call("Input.dispatchKeyEvent", { type: "keyUp", ...key });
	await at.browser.wait(`document.activeElement?.closest("[data-capture]")`);
	await at.browser.call("Input.insertText", { text: "ask Rui who owns the staging db" });
	await setTimeout(500);
	await at.shot("capture");
	await at.browser.enter();
	await at.browser.wait(`document.querySelector("[data-told=todo]")`);
	await setTimeout(500);
	await at.shot("told");
});

const RECAP = `WANTED: Login sessions that survive a restart.
SINCE: Pi moved them to Postgres and all 42 tests pass.
WAITS: Pi asks whether to delete expired rows every hour or every day.`;

const ASKS = "All 42 tests pass. Should expired rows be deleted every hour or every day?";
const HOURS_AWAY = 3.5;

it("Where was I?", async (t) => {
	const at = await stage(t, "adhd", { viewport: VIEW });
	const { session } = await shop(t, at, "sleep 4\n", [RECAP, "", ASKS]);
	await fill(at, session);
	await at.reads("All 42 tests pass.", "[data-transcript-answer]");
	await setTimeout(2000);

	await at.browser.evaluate(`{ const now = Date.now; Date.now = () => now() + ${String(HOURS_AWAY * 3_600_000)}; }`);

	await at.browser.evaluate(`dispatchEvent(new PointerEvent("pointermove"))`);
	await at.reads("Away for 3 hours", "[data-where]");
	await setTimeout(500);
	await at.shot("where");
});

it("several side chats", async (t) => {
	const at = await stage(t, "adhd", { viewport: VIEW });
	const { session } = await shop(t, at);
	await ask(at, session, { startWith: "nothing" }, "What does SameSite do?");
	await askedTwice(at, session);
	await at.press("[data-side-line] button");
	await at.reads("What does SameSite do?", "[data-side-list]");
	await at.shot("list");
});

it("a side chat on a phone", async (t) => {
	const at = await stage(t, "adhd", { viewport: PHONE });
	await at.browser.colorScheme("dark");
	const { session } = await shop(t, at);
	await ask(at, session, { startWith: "chat" }, "Why Postgres and not Redis?");
	await at.press("[data-side-line] button");
	await at.reads("Redis would be faster", "[data-side-chat]");
	await at.shot("phone");
});

const GOAL = "Login sessions survive a restart";
const SMALL_STEPS = ["Move them to Postgres", "Get the tests to pass", "Delete expired rows"];

const ADDRESS_FORM = {
	questions: [
		{
			label: "Address form",
			prompt: "Keep the old address form for guests?",
			type: "single",
			options: [
				{ label: "Yes, only for guests", description: "Nothing changes for people without an account." },
				{ label: "No, one form for all", description: "About 40 lines go away." },
			],
		},
	],
};

/** Three other sessions with a note each: one asks, one still works and one is finished. */
async function busy(t: TestContext, at: Stage): Promise<void> {
	const others = [
		{
			place: "Design",
			name: "Checkout redesign",
			asked: "Put the checkout on one page.",
			script: [script(`return await tools.pedroklein__ask__tools__ask(${JSON.stringify(ADDRESS_FORM)});`), "Done."],
			until: "Done.",
			note: "WANTED: A checkout on one page.\nSTANDS: Done, 18 tests pass. Pi asks about the address form.",
		},
		{
			place: "Home server",
			name: "Backup job",
			asked: "Move the backups to the new disk.",
			script: ["The job copies last month now."],
			until: "copies last month",
			note: "WANTED: Backups on the new disk.\nSTANDS: Last month is copied. The job still points at the old disk.",
		},
		{
			place: "Blog",
			name: "Feed order",
			asked: "Sort the feed by date.",
			script: ["The feed is sorted by date now."],
			until: "sorted by date now",
			note: "WANTED: Posts sorted by date.\nSTANDS: Finished. You have not read it yet.",
		},
	];

	for (const { place, name, asked, script: answers, until: said, note } of others) {
		const { home, session: make, open } = await homeWith(at, place, answers);
		const session = await make(name);
		await open(session);
		await at.say(asked, said);
		await answerWith(at, home, session, [note]);
	}

	await shop(t, at);
}

async function begin(at: Stage): Promise<void> {
	await at.press("[data-focus-row]");
	await at.type("[data-goal]", GOAL);

	for (const step of SMALL_STEPS) {
		await at.type("[data-small-step]", step);
		await at.browser.enter();
	}

	await at.reads("Posts sorted by date.", "[data-to-park]");
	await at.type('[aria-label="Your words for Checkout redesign"]', "Tell Rui when it is live.");
}

it("a focus, from its start to picking up the others", async (t) => {
	const at = await stage(t, "adhd", { more: [pluginFolder("ask")], viewport: VIEW });
	await busy(t, at);
	await begin(at);
	await at.shot("focus-start");
	await at.press("[data-begin-start]");
	await at.reads("3 sessions parked", "[data-focus-stack]");
	await at.press(`[aria-label="Done: ${SMALL_STEPS[0] ?? ""}"]`);
	await at.reads(SMALL_STEPS[1] ?? "", "[data-focus-goal] [data-step=current]");
	await at.shot("focus");
	await at.press("[data-rest-now]");
	await at.shot("focus-rest");
	await at.browser.escape();
	await at.press("[data-focus-stack]");
	await at.reads("Last month is copied.", "[data-parked-note]");
	await at.shot("focus-parked");
	await at.browser.escape();
	await at.choose("It is done");
	await at.reads("Pick up where you were");
	await at.shot("focus-pick-up");
});

it("a focus with two sessions", async (t) => {
	const at = await stage(t, "adhd", { more: [pluginFolder("ask")], viewport: VIEW });
	await busy(t, at);
	await begin(at);
	await at.press("[data-offered]:not(:has(:checked)) input");
	await at.press("[data-begin-start]");
	await at.reads("Add a session", "[data-focus-goal]");
	await at.reads("2 sessions parked", "[data-focus-stack]");
	await at.shot("focus-several");
});

it("a focus in rounds", async (t) => {
	const at = await stage(t, "adhd", { more: [pluginFolder("ask")], viewport: VIEW });
	await shop(t, at);
	await at.press("[data-focus-row]");
	await at.type("[data-goal]", GOAL);

	for (const step of SMALL_STEPS.slice(1)) {
		await at.type("[data-small-step]", step);
		await at.browser.enter();
	}

	await at.choose("Pomodoro");
	await at.press("[data-begin-start]");
	await at.reads("Round 1 of 4", "[data-focus-goal]");
	await at.press('[aria-label="More for this round"]');
	await at.reads("Start this round again", "[data-round-more]");
	await setTimeout(500);
	await at.shot("focus-more");
	await at.browser.escape();
	await at.browser.evaluate("{ const now = Date.now; Date.now = () => now() + 25 * 60_000; }");
	await at.reads("25 minutes are up.", "[data-round-line]");
	await at.shot("focus-round");
	await at.choose("Take 5 minutes");
	await at.choose("Back early");
	await at.reads("Ready for round 2?");
	await at.shot("focus-ready");
});

it("a focus on a phone", async (t) => {
	const at = await stage(t, "adhd", { more: [pluginFolder("ask")], viewport: VIEW });
	await busy(t, at);
	await begin(at);
	await at.press("[data-begin-start]");
	await at.reads(GOAL, "[data-focus-goal]");
	await at.size(PHONE);
	await at.browser.colorScheme("dark");
	await at.reads(GOAL, "[data-goal-above]");
	await setTimeout(500);
	await at.shot("focus-phone");
});
