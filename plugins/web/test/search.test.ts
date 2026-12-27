// Searches as an agent makes them: which provider answers, what it is asked, and what happens when none does.
import assert from "node:assert/strict";
import { afterEach, beforeEach, it } from "node:test";
import { braveFinds, exaFinds, searxngFinds } from "./internet.ts";
import { type World, world } from "./world.ts";

interface Found {
	readonly provider: string;
	readonly results: readonly { readonly title: string; readonly url: string; readonly date?: string }[];
	readonly note?: string;
}

const PAGE = "https://docs.shop.example/limits";

let w: World;

const search = async (args: object = { query: "order limits" }): Promise<Found> =>
	(await w.call("search", args)) as Found;

beforeEach(async () => {
	w = await world();
});

afterEach(async () => {
	await w.close();
});

it("searches with Brave as its settings say, and keeps what it found", async () => {
	await w.use("brave", "exa");
	w.net.answers.brave = braveFinds(PAGE);

	const found = await search({ query: "order limits", recent: "week", sites: ["docs.shop.example"] });

	assert.deepEqual(found, {
		provider: "Brave",
		results: [{ title: `About ${PAGE}`, url: PAGE, snippet: "What Brave says. … And more.", date: "2026-12-02" }],
	});

	const [asked] = w.net.asked;
	assert.ok(asked);
	assert.equal(w.net.asked.length, 1);
	assert.equal(asked.headers.get("x-subscription-token"), "brave-key");
	assert.equal(asked.url.searchParams.get("q"), "order limits site:docs.shop.example");
	assert.equal(asked.url.searchParams.get("freshness"), "pw");
	assert.equal(asked.url.searchParams.get("safesearch"), "moderate");

	const [source] = await w.sources();
	assert.equal(source?.url, PAGE);
	assert.equal(source.readAt, undefined);
});

it("goes on with the next provider when one fails, says so, and counts what each search cost", async () => {
	await w.use("brave", "exa", "searxng");
	w.net.answers.brave = () => new Response("{}", { status: 429 });
	w.net.answers.exa = exaFinds(PAGE);

	const found = await search();
	assert.equal(found.provider, "Exa");
	assert.equal(found.note, "Brave is over its limit. This used the next one.");
	assert.equal(w.net.visited.length, 0);

	const [, exa] = w.net.asked;
	assert.ok(exa);
	assert.equal(exa.headers.get("x-api-key"), "exa-key");
	assert.deepEqual(exa.body, { query: "order limits", type: "auto", numResults: 10, contents: { highlights: true } });

	const usage = await w.web(async (web) => Promise.resolve(web.usage.value));

	assert.deepEqual(
		usage.map(({ provider, searches, cost }) => ({ provider, searches, cost })),
		[{ provider: "exa", searches: 1, cost: 7 }],
	);
});

it("skips a provider without a key without a word", async () => {
	await w.use("searxng");

	await w.web(async (web, ctx) => {
		await web.addProvider({ provider: "brave" }, ctx);
		await web.moveProvider({ provider: "brave", to: 0 }, ctx);
	});

	w.net.answers.searxng = searxngFinds(PAGE);
	const found = await search();
	assert.equal(found.provider, "SearXNG");
	assert.equal(found.note, undefined);
	assert.equal(w.net.asked.length, 0);
	assert.match(w.net.visited[0] ?? "", /format=json/);
});

it("asks a person once when nobody answers", async () => {
	await w.use("brave");
	const [first, second] = [await search(), await search({ query: "something else" })];

	for (const { results, note } of [first, second]) {
		assert.deepEqual(results, []);
		assert.match(note ?? "", /^Brave refused its key\. A person was asked/);
	}

	const question = await w.asked();
	assert.deepEqual(question.input["failed"], [{ provider: "brave", why: "key" }]);
	assert.equal(await w.questions(), 1);
});

it("tries a provider for its settings", async () => {
	await w.use("searxng");
	const attempt = async () => w.web(async (web, ctx) => web.tryProvider({ provider: "searxng" }, ctx));

	w.net.answers.searxng = { status: 403 };
	assert.deepEqual(await attempt(), { kind: "failed", why: "no-json" });

	w.net.answers.searxng = searxngFinds(PAGE, "https://b.example/");
	const tried = await attempt();
	assert.equal(tried.kind === "works" ? tried.results : 0, 2);

	const brave = await w.web(async (web, ctx) => web.tryProvider({ provider: "brave" }, ctx));
	assert.deepEqual(brave, { kind: "failed", why: "no-key" });
});
