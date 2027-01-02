// A session open in a browser, for the plugin's page tests, and what they all do on it.
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import {
	BACKGROUND_CONTEXT as context,
	Question,
	type SessionId,
	sessionOf,
	type WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { makeThing, makeWorkspace, raiseAsServer, Things } from "@earendil-works/pi-roam/v1/server";
import { SessionDefaultsKind, SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import {
	ids,
	type OpenedPage,
	openPage,
	owner,
	Place,
	TEST_MODEL_PROVIDER,
	TEST_PLACES,
	targetPath,
	testModelProvider,
	type Viewport,
} from "@earendil-works/pi-roam/v1/testing";

const ROOT = fileURLToPath(new URL("../", import.meta.url));

export const ANSWER = "They go to Postgres, in a table with an expiry.";
export const SECOND = "Index the expiry column first.";
export const MAIN_BOX = '[contenteditable="true"]:not([data-side-chat] *)';

export interface Chatting extends OpenedPage {
	readonly home: WorkspaceId;
	readonly session: SessionId;
	/** Opens a session in the same place. */
	readonly goTo: (session: SessionId) => Promise<void>;
}

let page: Chatting | undefined;

/** The page of the test that runs. */
export function here(): Chatting {
	assert.ok(page);

	return page;
}

/** Closes it. */
export async function leave(): Promise<void> {
	await page?.close(context);
	page = undefined;
}

/** A person at a session whose agent has said `first`, as every conversation there does; `second` and SECOND come next. */
export async function chatting(viewport: Viewport, first = ANSWER, second = SECOND, plugin = ROOT): Promise<Chatting> {
	const opened = await openPage({ plugins: [plugin, TEST_MODEL_PROVIDER, TEST_PLACES], as: owner, viewport }, context);
	const { browser, server } = opened;
	const by = { kind: "person", person: opened.as.person } as const;

	const [pi, home] = await server.host.root(async (ctx) => {
		const things = await ctx.get(Things, {});
		const root = await things.pi({}, ctx);
		const made = await makeWorkspace(things, Place, { workspace: root, name: "Shop", input: {}, by }, ctx);

		return [root, made.workspace] as const;
	}, context);

	const provider = await testModelProvider(
		server,
		{ workspace: home, by: opened.as, script: [first, second, SECOND], name: "Demo" },
		context,
	);

	const session = await server.host.root(async (ctx) => {
		const things = await ctx.get(Things, {});
		const model = { provider, model: ids.model("faux-1"), thinking: "off" } as const;
		const defaults = { model, location: null, shared: true, opensWith: null };
		await makeThing(things, SessionDefaultsKind, { workspace: home, name: "Defaults", input: { defaults }, by }, ctx);
		const at = { workspace: home, name: "Login sessions", input: {}, by };

		return sessionOf((await makeWorkspace(things, SessionWorkspace, at, ctx)).workspace);
	}, context);

	const goTo = async (to: SessionId) => opened.open(targetPath([pi, home, to], { kind: "workspace", workspace: to }));

	await goTo(session);
	await browser.type(MAIN_BOX, "Where do login sessions go?");
	await browser.click('button[aria-label="Send"]');

	await browser.wait(
		`document.querySelector("[data-transcript-answer]")?.innerText.includes(${JSON.stringify(first.split("\n")[0])})`,
	);

	page = { ...opened, home, session, goTo };

	return page;
}

/** Waits until one of `selector` says `text`. */
export async function reads(selector: string, text: string): Promise<void> {
	await here().browser.wait(
		`[...document.querySelectorAll(${JSON.stringify(selector)})].some((e) => e.innerText.replace(/\\n+/g, "\\n").includes(${JSON.stringify(text)}))`,
	);
}

/** Presses what says `label` inside one of `within`, the last if there are several. */
export async function press(label: string, within: string, element = "button"): Promise<void> {
	const found = `[...document.querySelectorAll(${JSON.stringify(within)})].flatMap((e) => [...e.querySelectorAll(${JSON.stringify(element)})]).findLast((e) => e.innerText?.trim() === ${JSON.stringify(label)})`;
	await here().browser.wait(found);
	await here().browser.evaluate(`${found}.click()`);
}

/** Puts a question of `session` in the person's Inbox, as an agent that waits for an answer does. */
export async function ask(session: SessionId, question: string): Promise<void> {
	const { server, as } = here();

	await server.host.root(async (ctx) => {
		const by = { kind: "person", person: as.person } as const;
		const raise = { workspace: session, input: { question, choices: ["Yes", "No"] }, why: "", by, key: question };
		await raiseAsServer(await ctx.get(Things, {}), Question, raise, ctx);
	}, context);
}
