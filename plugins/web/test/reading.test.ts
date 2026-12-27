// Pages as an agent reads and cites them, and what a person's wishes about them do.
import assert from "node:assert/strict";
import { afterEach, beforeEach, it } from "node:test";
import { gzipSync } from "node:zlib";
import { searxngFinds } from "./internet.ts";
import { type World, world } from "./world.ts";

interface Read {
	readonly url: string;
	readonly title?: string;
	readonly date?: string;
	readonly text?: string;
	readonly next?: number;
	readonly problem?: string;
}

const LIMITS = `<!doctype html><title>Request limits &amp; more</title>
<meta property="article:modified_time" content="2026-12-02T08:00:00Z">
<nav><a href="/">Home</a> Menu</nav>
<main><h1>Request limits</h1><p>Every shop has limits, and they are the same for all plans that we sell today. They
exist so that one busy shop never slows down another one, and they rarely change.</p>
<h2>Orders</h2><p>A single call to <code>/orders</code> accepts up to 200&nbsp;orders. Larger calls are refused.</p>
<ul><li>One call at a time</li></ul><script>var no = "script";</script></main><footer>Imprint</footer>`;

let w: World;

const read = async (args: { readonly urls: readonly string[]; readonly from?: number }): Promise<readonly Read[]> =>
	(await w.call("read", args)) as readonly Read[];

const cite = async (url: string, quote: string) =>
	((await w.call("cite", { passages: [{ url, quote }] })) as { link?: string; problem?: string }[])[0] ?? {};

beforeEach(async () => {
	w = await world();
	await w.use("searxng");
	w.net.pages.set("/limits", { body: LIMITS });
});

afterEach(async () => {
	await w.close();
});

it("reads a page as text without its menus, and shows only passages that are really in it", async () => {
	const url = `${w.net.url}/limits`;
	const [page] = await read({ urls: [url] });

	assert.equal(page?.title, "Request limits & more");
	assert.equal(page.date, "2026-12-02");
	assert.match(page.text ?? "", /^# Request limits\n\nEvery shop has limits/);
	assert.match(page.text ?? "", /## Orders\n\nA single call to `\/orders` accepts up to 200 orders\./);
	assert.match(page.text ?? "", /- One call at a time/);
	assert.doesNotMatch(page.text ?? "", /Menu|script|Imprint/);

	assert.match((await cite(url, "A single call accepts 500 orders.")).problem ?? "", /word for word/);
	const { link } = await cite(`${url}#orders`, "“A single call to /orders accepts up to 200 orders.”");
	assert.equal(link, `[1](${url})`);
	assert.equal((await cite(url, "One call at a time")).link, link);
	assert.match((await cite(`${w.net.url}/never`, "One call")).problem ?? "", /read it first/);

	const [source] = await w.sources();
	assert.equal(source?.number, 1);

	assert.deepEqual(
		source.quotes.map(({ under }) => under),
		["Orders", "Orders"],
	);

	assert.match(source.opening ?? "", /^Every shop has limits/);
});

it("hands over a long page in parts, and unpacks what a server packed", async () => {
	const words = Array.from({ length: 6000 }, (_, at) => `word${String(at)}`).join(" ");
	w.net.pages.set("/long", { type: "text/plain", body: words });
	const url = `${w.net.url}/long`;
	const [first] = await read({ urls: [url] });
	assert.equal(first?.text?.length, first?.next);
	const [second] = await read({ urls: [url], from: first?.next ?? 0 });
	assert.ok(words.startsWith(`${first?.text ?? ""}${second?.text ?? ""}`));
	assert.equal(w.net.visited.length, 1);

	w.net.pages.set("/packed", {
		headers: { "content-encoding": "gzip" },
		body: gzipSync("<p>Packed, but still read.</p>") as unknown as string,
	});

	const [packed] = await read({ urls: [`${w.net.url}/packed`] });
	assert.equal(packed?.text, "Packed, but still read.");
});

it("says why a page can't be read, and asks nobody without the Browser plugin", async () => {
	w.net.pages.set("/private", { status: 302, headers: { location: "/login?next=/private" } });
	w.net.pages.set("/login?next=/private", { body: '<form><input type="password"></form>' });
	w.net.pages.set("/closed", { status: 403, body: "No robots" });
	w.net.pages.set("/image", { type: "image/png", body: "PNG" });
	w.net.pages.set("/app", { body: '<div id="root"></div>' });

	const paths = ["/private", "/closed", "/image", "/app", "/gone"];
	const pages = await read({ urls: paths.map((path) => `${w.net.url}${path}`) });

	assert.deepEqual(
		pages.map(({ problem }) => problem),
		[
			"It needs a sign-in.",
			"It blocks reading by programs.",
			"It isn't text.",
			"It has no text without a browser. Open it with the Browser tools, if you have them.",
			"The page doesn't exist.",
		],
	);

	assert.equal(await w.questions(), 0);
});

it("doesn't reach this machine or its network unless a place allows it, not even through a redirect", async () => {
	await w.web(async (web, ctx) => web.setReading({ reading: { offerBrowser: true, privateAddresses: false } }, ctx));

	const { port } = new URL(w.net.url);

	const urls = [
		w.net.url,
		`http://localhost:${port}/limits`,
		"http://[::1]/",
		"http://10.0.0.1/",
		"http://2130706433/",
	];

	for (const { problem } of await read({ urls })) {
		assert.match(problem ?? "", /private address/);
	}

	assert.deepEqual(w.net.visited, []);
});

it("tells the agent what a person added, asked for and dropped", async () => {
	const [a, b] = [`${w.net.url}/limits`, `${w.net.url}/other`];
	w.net.answers.searxng = searxngFinds(b);
	await w.call("search", { query: "limits" });
	assert.equal(await w.prompt(), undefined);

	await w.change(async (sources, ctx) => {
		await sources.add({ text: a }, ctx);
		await sources.add({ text: "Bulk orders" }, ctx);
		await sources.drop({ id: b, dropped: true }, ctx);
	});

	const told = (await w.prompt()) ?? "";
	assert.ok(told.includes(`- ${a}\n`), told);
	assert.ok(told.includes("- Bulk orders\n"), told);
	assert.ok(told.includes(`Don't use, cite or mention them:\n- ${b}`), told);

	const [dropped] = await read({ urls: [b] });
	assert.match(dropped?.problem ?? "", /dropped/);

	await read({ urls: [a] });
	await w.call("search", { query: "bulk orders" });
	assert.doesNotMatch((await w.prompt()) ?? "", /limits|Bulk/);

	await w.change(async (sources, ctx) => sources.drop({ id: b, dropped: false }, ctx));
	assert.equal(await w.prompt(), undefined);
});
