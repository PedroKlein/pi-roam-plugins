import dns from "node:dns";
import { mkdtemp, rm } from "node:fs/promises";
import { syncBuiltinESMExports } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { it, mock, type TestContext } from "node:test";
import { setTimeout } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import {
	type Ctx,
	BACKGROUND_CONTEXT as context,
	idOf,
	type PiRoamPrincipal,
	type ThingId,
	ThingsList,
	until,
	type WithTicks,
	type WorkspaceId,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import { makeThing, Things } from "@earendil-works/pi-roam/v1/server";
import { targetPath, within } from "@earendil-works/pi-roam/v1/testing";
import { type Settings, WebKind } from "../plugins/web/contract.ts";
import { FIRST_SETTINGS } from "../plugins/web/src/providers.ts";
import { type Internet, internet } from "../plugins/web/test/internet.ts";
import { homeWith, PHONE, type Stage, script, stage, WINDOW } from "./stage.ts";

const BROWSER = fileURLToPath(new URL("../plugins/browser/", import.meta.url));
const WEB = "tools.pedroklein__web__web";
const QUERY = "Northwind API orders per request limit";

const DOCS = "http://docs.northwind.example";
const LIMITS = `${DOCS}/limits`;
const CHANGES = `${DOCS}/changes`;
const STATUS = "http://status.northwind.example/409";
const FORUM = "http://forum.northwind.example/bulk";
const TIPS = "http://shoptips.example/tips";

const page = (title: string, day: string, body: string): { body: string } => ({
	body: `<title>${title}</title><meta property="article:modified_time" content="${day}"><main>${body}</main>`,
});

const PAGES = {
	"/limits": page(
		"Request limits",
		"2026-12-02",
		"<h2>Orders</h2><p>A single call to /orders accepts up to 200 orders. Larger calls are refused with error 413.</p>",
	),
	"/changes": page(
		"Version 7 changelog",
		"2026-09-14",
		"<h2>Changed</h2><p>The limit on /orders goes from 100 to 200 orders per call.</p>",
	),
	"/409": page(
		"Why am I getting error 409?",
		"2026-11-03",
		"<h2>Orders</h2><p>Only one call to /orders can run per shop. Wait for it to finish before you send the next.</p>",
	),
	"/bulk": page("Bulk import best practice?", "2026-05-08", "<p>We batch by 50 and it has been stable.</p>"),
	"/tips": page("10 Northwind tips for 2024", "2024-03-01", "<p>Remember, 100 orders is the hard limit.</p>"),
	"/webhooks": { status: 401, body: "Sign in" },
};

const TITLES: Readonly<Record<string, string>> = {
	[LIMITS]: "Request limits",
	[CHANGES]: "Version 7 changelog",
	[STATUS]: "Why am I getting error 409?",
	[FORUM]: "Bulk import best practice?",
	[TIPS]: "10 Northwind tips for 2024",
	"http://npm.example/northwind-sdk": "Northwind SDK for Node",
	[`${DOCS}/import`]: "Importing orders from a file",
	[`${DOCS}/errors`]: "Error codes",
};

const RESULTS = Object.entries(TITLES).map(([url, title]) => ({ url, title, description: title, text: title }));

type OwnersCtx = Ctx<PiRoamPrincipal>;

/** Made-up sites that answer from this machine. */
async function sites(t: TestContext, port = 80): Promise<Internet> {
	const net = await internet({ port });
	const real = dns.promises.lookup;

	const lookup = mock.method(dns.promises, "lookup", async (host: string, options: object) =>
		host.endsWith(".example") ? [{ address: "127.0.0.1", family: 4 }] : real(host, options),
	);

	syncBuiltinESMExports();

	for (const [path, answer] of Object.entries(PAGES)) {
		net.pages.set(path, answer);
	}

	net.answers.brave = () => Response.json({ web: { results: RESULTS } });
	net.answers.exa = () => Response.json({ results: [...RESULTS, ...RESULTS.slice(0, 2)] });

	t.after(async () => {
		lookup.mock.restore();
		syncBuiltinESMExports();
		await net.close();
	});

	return net;
}

/** The Web of the whole Pi, which the plugin makes. */
const globalWeb = async (at: Stage): Promise<ThingId> =>
	asAna(at, async (ctx) => {
		const { list } = await ctx.get(ThingsList, { workspace: at.pi, kind: WebKind.name, from: "" });
		const [row] = (await until(list, ({ rows }) => rows.length > 0, within("the Web", ctx))).rows;
		const thing = row === undefined ? undefined : idOf(WebKind, row);

		if (thing === undefined) {
			throw new Error("there is no Web");
		}

		return thing;
	});

const asAna = async <T>({ page: { server, as } }: Stage, work: (ctx: OwnersCtx) => Promise<T>): Promise<T> =>
	(await server.client(as, context)).root(work, context);

async function withWeb(
	at: Stage,
	workspace: WorkspaceId,
	thing: ThingId,
	work: (web: WithTicks<typeof WebKind.contract, ["keep"]>, ctx: OwnersCtx) => Promise<unknown>,
): Promise<void> {
	await asAna(at, async (ctx) => {
		const web = withTicks(await ctx.get(WebKind.contract, { workspace, thing }), "keep");

		if (web === undefined) {
			throw new Error("Ana may not change the Web");
		}

		await work(web, ctx);
	});
}

/** Gives Brave and Exa a key and lets the made-up sites be read. */
const ready = async (at: Stage): Promise<void> =>
	withWeb(at, at.pi, await globalWeb(at), async (web, ctx) => {
		await web.setKey({ provider: "brave", key: "demo" }, ctx);
		await web.setKey({ provider: "exa", key: "demo" }, ctx);
		await web.setReading({ reading: { offerBrowser: true, privateAddresses: true } }, ctx);
	});

const quote = (url: string, text: string): object => ({ url, quote: text });

const RESEARCH = script(
	`await ${WEB}__search(${JSON.stringify({ query: QUERY })});`,
	`await ${WEB}__read(${JSON.stringify({ urls: [LIMITS, CHANGES, STATUS, FORUM, TIPS] })});`,
	`return await ${WEB}__cite(${JSON.stringify({
		passages: [
			quote(LIMITS, "A single call to /orders accepts up to 200 orders. Larger calls are refused with error 413."),
			quote(CHANGES, "The limit on /orders goes from 100 to 200 orders per call."),
			quote(STATUS, "Only one call to /orders can run per shop. Wait for it to finish before you send the next."),
		],
	})});`,
);

const ANSWER = `No. One request takes 200 orders at most [1](${LIMITS}), and it was 100 until version 7 [2](${CHANGES}). Split your 500 into three requests.

Send them one after the other: Northwind refuses a second request while the first one is still running [3](${STATUS}).`;

const ASK = "Can we send 500 orders to Northwind in one request?";

async function researched(t: TestContext, viewport = WINDOW): Promise<Stage> {
	await sites(t);
	const at = await stage(t, "web", { viewport, more: [BROWSER] });
	await ready(at);
	const { session, open } = await homeWith(at, "Shop", [RESEARCH, ANSWER]);
	await open(await session("Order limits"));
	await at.say(ASK, "still running");
	await at.press('a[data-web-cite][aria-label="Show source 1"]');
	await at.reads("accepts up to 200 orders", "[data-web-sources]");

	// Pi drops an old page, as its reader would.
	await at.press('button[aria-label="Drop: 10 Northwind tips for 2024"]');
	await at.reads("Dropped by you");

	return at;
}

it("an answer with its sources beside the chat", async (t) => {
	const at = await researched(t, { ...WINDOW, height: 860 });
	await at.shot("sources");
	await at.browser.colorScheme("dark");
	await at.shot("sources-dark");
	await at.size(PHONE);
	await at.shot("sources-phone");
});

it("a search open to its results", async (t) => {
	const at = await researched(t, { ...WINDOW, height: 1100 });
	await at.press("[data-web-moment] summary");
	await at.reads("Importing orders from a file", "[data-web-moment] a");
	await at.shot("results");
});

/** A home folder of Ana's own for the settings files, so none is written to this machine's. */
async function homeFolder(t: TestContext): Promise<void> {
	const real = process.env["HOME"];
	const folder = await mkdtemp(join(tmpdir(), "web-shots-"));
	process.env["HOME"] = folder;

	t.after(async () => {
		process.env["HOME"] = real;
		await rm(folder, { recursive: true });
	});
}

/** The place Work, which searches with its own SearXNG. */
async function workWithItsOwn(at: Stage): Promise<void> {
	const { home } = await homeWith(at, "Work", []);

	const settings: Settings = {
		providers: [FIRST_SETTINGS.searxng],
		reading: { offerBrowser: true, privateAddresses: false },
	};

	const { thing } = await at.page.server.host.root(async (ctx) => {
		const by = { kind: "person", person: at.page.as.person } as const;

		return makeThing(
			await ctx.get(Things, {}),
			WebKind,
			{ workspace: home, name: "Web", input: { settings }, by },
			ctx,
		);
	}, context);

	await withWeb(at, home, thing, async (web, ctx) => web.keepIn({ path: "~/work-setup/web.json" }, ctx));
}

it("the settings", async (t) => {
	const net = await sites(t, 0);
	const at = await stage(t, "web", { viewport: { ...WINDOW, height: 1180 } });
	await homeFolder(t);
	await workWithItsOwn(at);

	const thing = await globalWeb(at);

	await withWeb(at, at.pi, thing, async (web, ctx) => {
		await web.setKey({ provider: "brave", key: "demo" }, ctx);
		await web.setKey({ provider: "exa", key: "demo" }, ctx);
		await web.tryProvider({ provider: "brave" }, ctx);
		await web.tryProvider({ provider: "exa" }, ctx);
		await web.keepIn({ path: "~/my-setup/web.json" }, ctx);
	});

	const { brave } = net.answers;

	net.answers.brave = async () => {
		await setTimeout(650);

		return brave();
	};

	await at.page.open(targetPath([at.pi], { kind: "thing", workspace: at.pi, thing }));
	await at.press('[data-web-provider="brave"] button[aria-expanded]');
	await at.shot("settings");
	await at.choose("~/my-setup/web.json");
	await at.reads("This page and the file are the same settings");
	await at.shot("settings-file");
	await at.press('[role="dialog"] button[aria-label="Close"]');
	await at.choose("Try a search");
	await at.reads("It works");
	await at.browser.colorScheme("dark");
	await at.size({ ...PHONE, height: 1500 });
	await at.shot("settings-phone");
	await at.size({ ...WINDOW, height: 1240 });
	await at.press('[data-web-provider="brave"] button[aria-expanded]');
	await at.choose("Add a provider");
	await at.shot("add-provider-dark");
	await at.browser.colorScheme("light");
	await at.shot("add-provider");
});

it("what a person is asked", async (t) => {
	const net = await sites(t);
	const at = await stage(t, "web", { more: [BROWSER], viewport: { ...WINDOW, height: 1100 } });
	await ready(at);
	net.answers.brave = () => new Response("", { status: 500 });

	const { session, open } = await homeWith(at, "Shop", [
		script(
			`await ${WEB}__search(${JSON.stringify({ query: "Northwind order webhooks" })});`,
			`return await ${WEB}__read({ urls: ["http://partners.northwind.example/webhooks"], purpose: "the webhook list" });`,
		),
		"The list of webhooks needs a sign-in, so I asked you to open it.",
		script(`return await ${WEB}__search(${JSON.stringify({ query: "Northwind webhooks" })});`),
		"I can’t search until the key works again.",
	]);

	await open(await session("Webhooks"));
	await at.say("Which webhooks does Northwind have for orders?", "needs a sign-in, so");
	await at.reads("This page needs you to sign in");

	await withWeb(at, at.pi, await globalWeb(at), async (web, ctx) => web.removeProvider({ provider: "exa" }, ctx));
	net.answers.brave = () => new Response("", { status: 401 });
	await at.say("Look for another page about it.", "until the key works");
	await at.reads("Web search stopped");
	await at.shot("asked");
	await at.browser.colorScheme("dark");
	await at.shot("asked-dark");
});
