// Several people in one session: who has control when one of them leaves or another steps in, and who an agent asks.
import assert from "node:assert/strict";
import { it } from "node:test";
import {
	type Ctx,
	BACKGROUND_CONTEXT as context,
	editor,
	type PiRoamPrincipal,
	participant,
	type Reference,
	Request,
	RequestInbox,
} from "@earendil-works/pi-roam/v1";
import type { ConversationKey } from "@earendil-works/pi-roam/v1/harness";
import { SignIns } from "@earendil-works/pi-roam/v1/server/sign-in";
import { person } from "@earendil-works/pi-roam/v1/testing";
import { BrowserView, VIEW_PATH } from "../contract.ts";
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
			await press("Take over");
			await line("You have control. The agent is waiting.");
			await held.take({}, ctx);
			await line("Ana has control. The agent is waiting.");
			socket.close();
		});

		await say("Read it.", "I read it.");
	},
);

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
async function viewSocket(
	{ page: { server }, session }: Browsing,
	{ person: subject, name }: Person,
): Promise<WebSocket> {
	const { url } = await server.host.root(async (ctx) => {
		const signIns = await ctx.get(SignIns, {});

		const { signIn } = await signIns.issue(
			{ person: subject, name, provider: "test", subject, label: "", kind: "browser" },
			ctx,
		);

		return signIns.urlToken({ signIn, path: `${VIEW_PATH}/${session}/${MAIN}` }, ctx);
	}, context);

	return new WebSocket(new URL(url, `ws://127.0.0.1:${String(server.port)}`));
}

async function requests(ctx: Ctx<PiRoamPrincipal>) {
	const { rows } = await (await ctx.get(RequestInbox, {})).actionablePage({ limit: 10 }, ctx);

	return rows.map(({ request }) => request);
}

async function asked(at: Browsing, who: Person) {
	return as(at, who, requests);
}
