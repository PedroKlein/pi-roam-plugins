// Several people in one session: who has control when one of them leaves or another steps in, and who an agent asks.
import assert from "node:assert/strict";
import { join } from "node:path";
import { it } from "node:test";
import {
	type Ctx,
	until as chordUntil,
	BACKGROUND_CONTEXT as context,
	editor,
	idOf,
	PI_WORKSPACE,
	type PiRoamPrincipal,
	participant,
	type Reference,
	Request,
	RequestInbox,
	ThingsList,
	viewer,
} from "@earendil-works/pi-roam/v1";
import type { ConversationKey } from "@earendil-works/pi-roam/v1/harness";
import { SignIns } from "@earendil-works/pi-roam/v1/server/sign-in";
import { person, SHOTS, within } from "@earendil-works/pi-roam/v1/testing";
import { BrowserView, PageOpener, ToolsKind, VIEW_PATH } from "../contract.ts";
import { type Browsing, browsing, PAGE_SKIP, site, TOOLS, until } from "./browsing.ts";

type Person = Browsing["page"]["as"];

const MAIN = "1" as ConversationKey;
const ASKS = `return await ${TOOLS}.handoff({ reason: "Sign in to Northwind." })`;

it(
	"gives control back when the driver's page goes away, and lets another Editor take over",
	{ skip: PAGE_SKIP },
	async () => {
		await using pages = await site({ "/": "<title>Orders</title>" });
		await using at = await browsing([
			[`return await ${TOOLS}.open({ url: "${pages.url}/" })`, "It is open."],
			[`return await ${TOOLS}.read({})`, "I read it."],
		]);
		const { browser, page, press, say } = at;
		const ana = await person(page.server, { name: "Ana", in: [at.home], role: editor }, context);
		await say("Open it.", "It is open.");

		await view(at, ana, async (held, ctx) => {
			const socket = await viewSocket(at, ana);

			await new Promise((resolve, reject) => {
				socket.addEventListener("message", resolve, { once: true });
				socket.addEventListener("error", reject, { once: true });
			});

			const line = async (text: string) =>
				browser.wait(`document.querySelector("[data-browser-pane] output")?.innerText === ${JSON.stringify(text)}`);

			await held.take({}, ctx);
			await line("Ana has control. The agent is waiting.");
			await press("Ask for control");
			await line("You asked Ana for control.");
			await press("Take over now");
			await line("You have control. The agent is waiting.");
			await held.take({}, ctx);
			await line("Ana has control. The agent is waiting.");
			socket.close();
		});

		await say("Read it.", "I read it.");
	},
);

it("lets the driver give control to who asks for it, or keep it", { skip: PAGE_SKIP }, async () => {
	await using pages = await site({ "/": "<title>Orders</title>" });
	await using at = await browsing([[`return await ${TOOLS}.open({ url: "${pages.url}/" })`, "It is open."]]);
	const { browser, page, press, say } = at;
	const ana = await person(page.server, { name: "Ana", in: [at.home], role: editor }, context);
	const ben = await person(page.server, { name: "Ben", in: [at.home], role: participant }, context);
	await say("Open it.", "It is open.");
	await press("Take control");
	await browser.wait(`document.querySelector("[data-browser-pane] output")?.innerText.startsWith("You have control")`);
	await assert.rejects(view(at, ben, async (held, ctx) => held.askControl({}, ctx)));

	await view(at, ana, async (held, ctx) => {
		await held.askControl({}, ctx);
		await browser.wait(`document.querySelector("[data-browser-asker=Ana]")`);
		await browser.screenshot(join(SHOTS, "browser-asker.png"));
		await press("Keep it");
		await chordUntil(held.askers, (askers) => askers.length === 0, within("the no", ctx));
		await held.askControl({}, ctx);
		await press("Give it to Ana");
		await chordUntil(held.driver, (driver) => driver?.you === true, within("control", ctx));
	});

	await browser.wait(`!document.querySelector("[data-browser-asker]")`);
});

it(
	"opens a page for a person who then has control, but not while someone else has it",
	{ skip: PAGE_SKIP },
	async () => {
		await using pages = await site({ "/": "<title>Orders</title>" });
		await using at = await browsing([]);
		const ana = await person(at.page.server, { name: "Ana", in: [at.home], role: editor }, context);
		const ben = await person(at.page.server, { name: "Ben", in: [at.home], role: participant }, context);

		const open = async (who: Person) =>
			as(at, who, async (ctx) =>
				(await ctx.get(PageOpener, { session: at.session, conversation: MAIN })).open(
					{ url: `${pages.url}/` },
					ctx,
				),
			);

		await assert.rejects(open(ben));
		await open(ana);

		assert.equal(at.look("get", "title")["title"], "Orders");

		await view(at, ana, async (held, ctx) =>
			chordUntil(held.driver, (driver) => driver?.you === true, within("control", ctx)),
		);

		await assert.rejects(open(at.page.as));
	},
);

it("hides the live page from Viewers where the switch is off", { skip: PAGE_SKIP }, async () => {
	await using at = await browsing([]);
	const vic = await person(at.page.server, { name: "Vic", in: [at.home], role: viewer }, context);
	const ben = await person(at.page.server, { name: "Ben", in: [at.home], role: participant }, context);

	const address = async (who: Person) => {
		const client = at.page.server.client({ ...who, signIn: await signInOf(at, who) }, context);

		return (await client).root(
			async (ctx) =>
				(await (await ctx.get(BrowserView, { session: at.session, conversation: MAIN })).watch({}, ctx)).url,
			context,
		);
	};

	assert.notEqual(await address(vic), null);
	const socket = await viewSocket(at, vic);

	const closed = new Promise<CloseEvent>((resolve) => {
		socket.addEventListener("close", resolve, { once: true });
	});

	await as(at, at.page.as, async (ctx) => {
		const { list } = await ctx.get(ThingsList, { workspace: PI_WORKSPACE, kind: ToolsKind.name, from: "" });
		const [row] = (await chordUntil(list, ({ rows }) => rows.length > 0, within("the switches", ctx))).rows;
		const thing = row === undefined ? undefined : idOf(ToolsKind, row);
		assert.ok(thing);
		const switches = await ctx.get(ToolsKind.contract, { workspace: PI_WORKSPACE, thing });
		await switches.switchTool?.({ tool: "viewers", on: false }, ctx);
	});

	assert.equal((await closed).reason, "hidden");
	assert.equal(await address(vic), null);
	assert.notEqual(await address(ben), null);
});

it("asks only the people who may take control, until one does it or none can", { skip: PAGE_SKIP }, async () => {
	await using at = await browsing([
		[ASKS, "I asked."],
		["return 1", "I'll do without it."],
	]);
	const { browser, page, say } = at;
	const ana = await person(page.server, { name: "Ana", in: [at.home], role: editor }, context);
	const ben = await person(page.server, { name: "Ben", in: [at.home], role: participant }, context);
	await say("Export the orders.", "I asked.");
	await until(async () => (await asked(at, ana)).length === 1);
	assert.deepEqual(await asked(at, ben), []);

	await as(at, ana, async (ctx) => {
		const [request] = await requests(ctx);
		assert.ok(request);
		await (await ctx.get(Request, { request })).decline?.({}, ctx);
	});

	const card = `document.querySelector("[data-browser-asks]")`;
	assert.deepEqual(await asked(at, ana), []);
	assert.equal((await asked(at, page.as)).length, 1);
	await browser.wait(card);
	await browser.evaluate(`[...${card}.querySelectorAll("button")].at(-1).click()`);
	await browser.wait(`document.querySelector("[data-browser-ended=declined]")`);
	await browser.wait(`document.body.innerText.includes("I'll do without it.")`);
});

async function as<T>(at: Browsing, who: Person, fn: (ctx: Ctx<PiRoamPrincipal>) => Promise<T>): Promise<T> {
	return (await at.page.server.client(who, context)).root(fn, context);
}

async function view<T>(
	at: Browsing,
	who: Person,
	fn: (held: Reference<typeof BrowserView>, ctx: Ctx<PiRoamPrincipal>) => Promise<T>,
): Promise<T> {
	return as(at, who, async (ctx) => fn(await ctx.get(BrowserView, { session: at.session, conversation: MAIN }), ctx));
}

/** The live view as `who`'s page opens it: a socket at an address signed in for them. */
async function viewSocket(at: Browsing, who: Person): Promise<WebSocket> {
	const signIn = await signInOf(at, who);

	const { url } = await at.page.server.host.root(
		async (ctx) => (await ctx.get(SignIns, {})).urlToken({ signIn, path: `${VIEW_PATH}/${at.session}/${MAIN}` }, ctx),
		context,
	);

	return new WebSocket(new URL(url, `ws://127.0.0.1:${String(at.page.server.port)}`));
}

async function signInOf(at: Browsing, { person: subject, name }: Person) {
	const { signIn } = await at.page.server.host.root(
		async (ctx) =>
			(await ctx.get(SignIns, {})).issue(
				{ person: subject, name, provider: "test", subject, label: "", kind: "browser" },
				ctx,
			),
		context,
	);

	return signIn;
}

async function requests(ctx: Ctx<PiRoamPrincipal>) {
	const { rows } = await (await ctx.get(RequestInbox, {})).actionablePage({ limit: 10 }, ctx);

	return rows.map(({ request }) => request);
}

async function asked(at: Browsing, who: Person) {
	return as(at, who, requests);
}
