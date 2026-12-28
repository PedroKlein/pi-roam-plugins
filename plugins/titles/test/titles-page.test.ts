// A title as a person meets it on a page: written for a session started without a name, and shown above the chat while
// the sidebar is open.
import assert from "node:assert/strict";
import { afterEach, beforeEach, it } from "node:test";
import { fileURLToPath } from "node:url";
import {
	BACKGROUND_CONTEXT as context,
	idOf,
	type SessionId,
	sessionOf,
	ThingsList,
	until,
	Workspace,
	type WorkspaceId,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import type { ModelChoice } from "@earendil-works/pi-roam/v1/harness";
import { makeWorkspace, Things } from "@earendil-works/pi-roam/v1/server";
import { AgentKind, SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import {
	BROWSER_SKIP,
	DESKTOP,
	ids,
	type OpenedPage,
	openPage,
	owner,
	TEST_MODEL_PROVIDER,
	targetPath,
	testModelProvider,
} from "@earendil-works/pi-roam/v1/testing";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const ASKED = "hey, can you look at why the checkout page charges people twice when they press pay two times?";
const TITLE = "Fix double charge at checkout";

let page: OpenedPage;
let pi: WorkspaceId;

beforeEach(async () => {
	if (BROWSER_SKIP === false) {
		page = await openPage({ plugins: [ROOT, TEST_MODEL_PROVIDER], as: owner, viewport: DESKTOP }, context);
		pi = await page.server.host.root(async (ctx) => (await ctx.get(Things, {})).pi({}, ctx), context);
	}
});

afterEach(async () => {
	if (BROWSER_SKIP === false) {
		await page.close(context);
	}
});

it("writes a title over the first message and shows it above the chat", { skip: BROWSER_SKIP }, async () => {
	const session = await start([`"${TITLE}."`]);
	await send(ASKED);
	await named(session, TITLE);

	await page.browser.wait(
		`document.querySelector("[data-title-bar-title]")?.innerText.includes(${JSON.stringify(TITLE)})`,
	);
});

it("asks again after the next answer when the first message says too little", { skip: BROWSER_SKIP }, async () => {
	const session = await start(["NONE"]);
	await send("hi");
	await named(session, "hi");
	await page.browser.wait(`document.querySelector("[data-coding-session]")?.innerText.includes("NONE")`);
	await runOn(session, [TITLE]);
	await send(ASKED);
	await named(session, TITLE);
});

async function start(answers: readonly string[]): Promise<SessionId> {
	const model = await modelGiving(answers);

	const session = await page.server.host.root(async (ctx) => {
		const by = { kind: "person", person: page.as.person } as const;
		const input = { model, nameFromFirstMessage: true };
		const at = { workspace: pi, name: "New session", input, by };
		const made = await makeWorkspace(await ctx.get(Things, {}), SessionWorkspace, at, ctx);

		return sessionOf(made.workspace);
	}, context);

	await page.open(targetPath([pi, session], { kind: "workspace", workspace: session }));

	return session;
}

/** The test model answers by how many answers a request holds, so a title's request always gets the first. */
async function modelGiving(answers: readonly string[]): Promise<ModelChoice> {
	const at = { workspace: pi, by: page.as, script: answers, name: "Demo" };
	const provider = await testModelProvider(page.server, at, context);

	return { provider, model: ids.model("faux-1"), thinking: "off" };
}

async function runOn(session: SessionId, answers: readonly string[]): Promise<void> {
	const model = await modelGiving(answers);

	await (await page.server.client(page.as, context)).root(async (ctx) => {
		const list = await ctx.get(ThingsList, { workspace: session, kind: AgentKind.name, from: "" });
		const row = (await until(list.list, ({ rows }) => rows.length > 0, ctx)).rows[0];
		const thing = row === undefined ? undefined : idOf(AgentKind, row);
		assert.ok(thing);
		const agent = await ctx.get(AgentKind.contract, { workspace: session, thing });
		const main = await until(agent.main, (key) => key !== null, ctx);
		assert.ok(main);
		await withTicks(agent, "configure")?.setModel({ conversation: main, model }, ctx);
	}, context);
}

async function send(text: string): Promise<void> {
	await page.browser.wait(`document.querySelector('[contenteditable="true"]')`);
	await page.browser.type('[contenteditable="true"]', text);
	await page.browser.click('button[aria-label="Send"]');
}

async function named(session: SessionId, name: string): Promise<void> {
	await page.server.host.root(async (ctx) => {
		const { info } = await ctx.get(Workspace, { workspace: session });
		await until(info, (now) => now.name === name, ctx);
	}, context);
}
