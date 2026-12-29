import { execFileSync } from "node:child_process";
import { rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { it, type TestContext } from "node:test";
import { callAnswer } from "@earendil-works/pi-roam/v1/testing";
import { liveModel } from "../plugins/coordinator/test/live-model.ts";
import { answersWith } from "../plugins/coordinator/test/world.ts";
import { folderNamed, homeWith, PHONE, type Stage, stage } from "./stage.ts";

const WIDE = { width: 1360, height: 840, phone: false };

const ANSWERS = [
	"They live in a map in `auth.ts`, so a restart signs everyone out. A table or a cache would keep them.",
	"Postgres is there already and one query per request is cheap. Redis is faster, and one more thing to run.",
	"Done. The migration adds a `sessions` table with the person, the token and when it expires.",
	"Done. The store has `get`, `set` and `delete`, and the handlers no longer touch the table.",
	"Added the index in the same migration. Expired rows still stay in the table until something deletes them.",
	"Each read now deletes that session if it has expired. Sessions nobody reads again stay until the next login by the same person.",
	callAnswer("bash", { command: "while [ -e auth.ts ]; do sleep 0.2; done" }),
];

const rowOf = (said: string): string =>
	`[...document.querySelectorAll("[data-tree-row]")].find((e) => e.innerText.includes(${JSON.stringify(said)}))`;

/** Picks `act` in the menu of the message that says `said`. */
async function pick({ browser, press }: Stage, said: string, act: string): Promise<void> {
	await browser.wait(rowOf(said));
	await browser.evaluate(`${rowOf(said)}.setAttribute("data-shot-row", "")`);
	await press("[data-shot-row]");
	await browser.evaluate(`document.querySelector("[data-shot-row]")?.removeAttribute("data-shot-row")`);

	if (act !== "") {
		await press(`[data-tree-act="${act}"]`);
	}
}

/** Sends `text` on the branch the chat stands on, and waits until it is where the chat stands. */
async function say(at: Stage, text: string, answer = ""): Promise<void> {
	await at.browser.wait(`document.querySelector('[contenteditable="true"]')`);
	await at.browser.type('[contenteditable="true"]', text);
	await at.browser.click('button[aria-label="Send"]');
	await at.reads(text, '[data-here="true"]');
	await at.reads(answer);
}

async function name(at: Stage, said: string, called: string): Promise<void> {
	await pick(at, said, "name");
	await at.type("[data-tree-form] input", called);
	await at.choose("Save");
	await at.reads(called, "[data-tree-row]");
}

async function shop(t: TestContext, viewport = WIDE): Promise<Stage> {
	const folder = await folderNamed(t, "shop");
	t.after(async () => rm(`${folder}-index-the-expiry-column`, { recursive: true, force: true }));
	const git = (...args: readonly string[]) => execFileSync("git", [...args], { cwd: folder });
	git("init", "-q");
	await writeFile(join(folder, "auth.ts"), "export const sessions = new Map();\n");
	git("add", ".");
	git("-c", "user.name=Ana", "-c", "user.email=ana@example.com", "commit", "-qm", "Add sign-in");

	const at = await stage(t, "tree", { viewport });
	const { session, open } = await homeWith(at, "Shop", ANSWERS, folder);
	await open(await session("Login sessions"));

	return at;
}

/** Ends the command of the branch that still works, which Pi would wait for at its end. */
const endWork = async (): Promise<void> => rm("/tmp/shop/auth.ts");

async function openTree(at: Stage): Promise<void> {
	await at.press('button[aria-label="Add a view"]');
	await at.choose("Tree");
	await at.reads("1 message, 1 branch", "[data-tree]");
}

/** The chat of the first picture: three ways left, and the one that was kept. */
async function grown(at: Stage): Promise<void> {
	await at.say("Move the login sessions out of memory", "signs everyone out");
	await openTree(at);
	await say(at, "Postgres or Redis?", "one more thing to run");
	await say(at, "Try Redis first", "The migration adds");
	await say(at, "Add it to docker compose", "The store has");
	await pick(at, "Try Redis first", "before");
	await at.browser.wait(`document.querySelector("[data-tree-new]")`);
	await clearBox(at);
	await say(at, "Go with Postgres", "The migration adds");
	await name(at, "Try Redis first", "Redis");
	await say(at, "Read them through a small store", "The store has");
	await say(at, "Keep an in-memory cache in front", "Added the index");
	await say(at, "What happens with two servers?", "Each read now deletes");
	await pick(at, "Keep an in-memory cache", "after");
	await at.browser.wait(`document.querySelector("[data-tree-new]")`);
	await say(at, "Tell the others through NOTIFY", "Each read now deletes");
	await say(at, "Show me the trigger");
	await pick(at, "Keep an in-memory cache", "before");
	await at.browser.wait(`document.querySelector("[data-tree-new]")`);
	await clearBox(at);
	await say(at, "Index the expiry column", "Added the index");
	await name(at, "Keep an in-memory cache", "With a cache");
	await say(at, "Clean up when a session is read", "Each read now deletes");
}

/** Empties the message box, which holds the words of the message a branch starts in place of. */
async function clearBox({ browser }: Stage): Promise<void> {
	const box = `document.querySelector('[contenteditable="true"]')`;
	await browser.wait(`${box}?.innerText.trim() !== ""`);
	await browser.click('[contenteditable="true"]');
	await browser.evaluate(`document.execCommand("selectAll")`);
	await browser.evaluate(`document.execCommand("delete")`);
	await browser.wait(`${box}?.innerText.trim() === ""`);
}

it("the tree beside the chat, a message's menu, a new branch and a new session", async (t) => {
	const at = await shop(t);
	await grown(at);
	await at.shot("tree");
	await pick(at, "Index the expiry column", "");
	await at.shot("menu");
	await at.press('[data-tree-act="before"]');
	await at.browser.wait(`document.querySelector("[data-tree-new]")`);
	await at.browser.type('[contenteditable="true"]', ", and partition the table by month");
	await at.press("[data-tree-summary]");
	await at.browser.wait(`document.querySelector("[data-tree-note]")`);
	await at.shot("summary");
	await at.press("[data-tree-stay]");
	await at.reads("Each read now deletes");
	await pick(at, "Index the expiry column", "session");
	await at.press("[data-tree-worktree]");
	await at.shot("session");
	await at.choose("Open session");
	await at.reads("Copied from another session");
	await endWork();
});

const REDIS = [
	"## Did",
	"- Kept sessions as Redis keys that expire",
	"- Added Redis to docker compose",
	"## Result",
	"- Expired sessions need no clean-up",
	"## Open",
	"- How Redis is backed up",
	"- The tests were not run",
].join("\n");

const POSTGRES = [
	"## Did",
	"- Added a `sessions` table, read through a small store",
	"- Deleted expired rows when a session is read",
	"## Result",
	"- One service less to run",
	"- A request takes one more query",
	"## Open",
	"- Sessions nobody reads stay until the next login",
].join("\n");

it("what is found in answers, two branches side by side and a hidden one", async (t) => {
	const model = await liveModel((held) => (held.includes("Go with Postgres") ? POSTGRES : REDIS));

	t.after(() => {
		model.close();
	});

	const folder = await folderNamed(t, "shop");
	const backend = join(import.meta.dirname, "../testing/gateway-backend");
	const at = await stage(t, "tree", { more: [backend], viewport: WIDE });
	const { session, open } = await homeWith(at, "Shop", ["ok"], folder);
	const chat = await session("Login sessions");
	await answersWith({ server: at.page.server, owner: at.page.as }, chat, model.at("shop"));
	await open(chat);
	const writes = (path: string) => callAnswer("write", { path: join(folder, path), content: "" });

	model.next(
		"shop",
		"They live in a map in `auth.ts`, so a restart signs everyone out.",
		"Postgres is there already. Redis is faster, and one more thing to run.",
		writes("compose.yml"),
		writes("sessions.ts"),
		"Done. Redis can expire keys by itself, so no clean-up is needed.",
		"Added it. The app waits until Redis answers.",
		writes("migrations/014_sessions.sql"),
		writes("sessions.ts"),
		"Done. The migration adds a `sessions` table with the person, the token and when it expires.",
		"Added the index in the same migration. Expired rows still stay in the table until something deletes them.",
		writes("sessions.ts"),
		"Each read now deletes that session if it has expired.",
	);

	await at.say("Move the login sessions out of memory", "signs everyone out");
	await openTree(at);
	await say(at, "Postgres or Redis?", "one more thing to run");
	await say(at, "Try Redis first", "expire keys by itself");
	await say(at, "Add it to docker compose", "waits until Redis");
	await pick(at, "Try Redis first", "before");
	await at.browser.wait(`document.querySelector("[data-tree-new]")`);
	await clearBox(at);
	await say(at, "Go with Postgres", "The migration adds");
	await name(at, "Try Redis first", "Redis");
	await say(at, "Index the expiry column", "Added the index");
	await say(at, "Clean up when a session is read", "Each read now deletes");
	await at.type("[data-tree] input", "expir");
	await at.reads("Redis can expire", "[data-tree-found]");
	await at.shot("search");
	await at.browser.evaluate(`document.querySelector("[data-tree] input").select()`);
	await at.browser.call("Input.dispatchKeyEvent", { type: "keyDown", key: "Backspace", windowsVirtualKeyCode: 8 });
	await pick(at, "Try Redis first", "compare");
	await at.reads("How Redis is backed up", "[data-tree-column]");
	await at.reads("One service less", "[data-tree-column]");
	await at.shot("compare");
	await at.choose("Close");
	await at.browser.wait(`!document.querySelector("[data-tree-compare]")`);
	await pick(at, "Try Redis first", "hide");
	await at.choose("Show");
	await at.reads("Bring back", "[data-tree-hidden]");
	await at.shot("hidden");
});

it("the tree on a phone", async (t) => {
	const at = await shop(t);
	await grown(at);
	await at.size(PHONE);
	await at.browser.colorScheme("dark");
	await at.choose("Tree");
	await at.shot("phone");
	await endWork();
});
