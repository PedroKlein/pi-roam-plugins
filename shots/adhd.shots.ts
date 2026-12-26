import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { it, type TestContext } from "node:test";
import { setTimeout } from "node:timers/promises";
import {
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
import { type Ask, Notes, SideChats, Todos } from "../plugins/adhd/contract.ts";
import { folderNamed, homeWith, modelIn, PHONE, type Stage, stage } from "./stage.ts";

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
	["pi", "Write ADRs for the session table and the expiry."],
	["pi", "Check the login flow on staging with an expired cookie."],
	["pi", "Compare the new table with what Rui proposed in March."],
	["pi", "Update the deploy notes."],
	["me", "400 requests a second is fine. Index the expiry column first."],
	["me", "Ask Rui who owns the staging database"],
] as const;

interface Shop {
	readonly home: WorkspaceId;
	readonly session: SessionId;
}

/** A shop's session whose agent runs its tests for as long as the pictures take. Side chats there give ANSWERS. */
async function shop(t: TestContext, at: Stage, test = "sleep 90\n"): Promise<Shop> {
	const folder = await folderNamed(t, "webshop");
	await writeFile(join(folder, "session.ts"), "export const sessions = new Map<string, Session>();\n");
	await writeFile(join(folder, "test.sh"), test);

	const run = callAnswer("bash", { command: "sh test.sh sessions" });
	const { home, session: make, open } = await homeWith(at, "Shop", [PLANNED, run, "All pass."], folder);
	const session = await make("Login sessions");
	await open(session);
	await at.say(ASKED, PLANNED);
	await at.say("Go ahead.", "test.sh");

	await answerWith(at, home, session, ANSWERS);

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

	await (await at.page.server.client(at.page.as, context)).root(async (ctx) => {
		const notes = must(withTicks(await ctx.get(Notes, { session }), "send"));

		for (const [whom, text] of KEPT) {
			await notes.keep({ whom, parts: [text] }, ctx);
		}
	}, context);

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

const TODOS = [
	["Read how others split long agent sessions", false],
	["Renew the certificate of the home server", false],
	["Try the checkout with a saved card on Safari", true],
	["Update the deploy notes with the new migration step", true],
	["Ask Rui who owns the staging database", true],
	["Answer the review of the search page", false],
	["Move the backups to the new disk", false],
] as const;

it("the todo list", async (t) => {
	const at = await stage(t, "adhd", { viewport: VIEW });
	const { session } = await shop(t, at);

	await (await at.page.server.client(at.page.as, context)).root(async (ctx) => {
		const todos = await ctx.get(Todos, {});

		for (const [text, here] of TODOS) {
			await todos.add({ id: text, text, from: here ? { session, name: "Login sessions" } : null }, ctx);
		}

		await todos.focus({ id: TODOS[4][0] }, ctx);
		await todos.finish({ id: TODOS[5][0], done: true }, ctx);
		await todos.finish({ id: TODOS[6][0], done: true }, ctx);
	}, context);

	await at.reads("5", "[data-todo-row]");
	await at.press("[data-todo-row]");
	await at.reads("Ask Rui", "[data-todo-now]");
	await setTimeout(500);
	await at.shot("todo");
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
