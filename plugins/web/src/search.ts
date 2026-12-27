// One search with one provider: its request, and its answer as results. Server code only.
import type { Failed, Recent, Result } from "../contract.ts";
import type { Provider } from "./providers.ts";

const TIMEOUT_MS = 15_000;
/** Exa's deep types say they may take 15 seconds. */
const DEEP_TIMEOUT_MS = 40_000;
const SNIPPET_MAX = 1200;
const QUERY_MAX = 600;

export interface Query {
	readonly text: string;
	readonly recent?: Recent | undefined;
	readonly sites?: readonly string[] | undefined;
}

/** A provider didn't answer a search, and why. */
export class SearchError extends Error {
	readonly why: Failed["why"];

	constructor(why: Failed["why"], message: string) {
		super(message);
		this.why = why;
	}
}

type Json = Readonly<Record<string, unknown>>;

/** Searches with `provider`; throws a `SearchError`. */
export async function searchWith(
	provider: Provider,
	key: string,
	query: Query,
	signal?: AbortSignal,
): Promise<readonly Result[]> {
	switch (provider.use) {
		case "brave":
			return brave(provider, key, query, signal);
		case "exa":
			return exa(provider, key, query, signal);
		case "searxng":
			return searxng(provider, query, signal);
	}
}

type Settings<Use extends Provider["use"]> = Extract<Provider, { use: Use }>;

const FRESHNESS = { day: "pd", week: "pw", month: "pm", year: "py" } as const;

async function brave(
	{ country, language, safeSearch, extraSnippets }: Settings<"brave">,
	key: string,
	query: Query,
	signal?: AbortSignal,
): Promise<readonly Result[]> {
	const params = new URLSearchParams({
		q: withSites(query),
		country,
		search_lang: language,
		safesearch: safeSearch,
		count: "10",
		extra_snippets: String(extraSnippets),
		text_decorations: "false",
		...(query.recent === undefined ? {} : { freshness: FRESHNESS[query.recent] }),
	});

	const answer = await ask(
		`https://api.search.brave.com/res/v1/web/search?${params.toString()}`,
		{ headers: { accept: "application/json", "x-subscription-token": key } },
		{ signal, refused: (status, body) => [401, 403].includes(status) || body.includes("SUBSCRIPTION_TOKEN") },
	);

	return listIn((answer["web"] as Json | undefined)?.["results"]).map((row) =>
		result(row["title"], row["url"], [row["description"], ...listIn(row["extra_snippets"])], row["page_age"]),
	);
}

const MAX_AGE = { "when-needed": undefined, always: 0, never: -1 } as const;
const DAYS = { day: 1, week: 7, month: 31, year: 365 } as const;

async function exa(
	{ type, results, freshPages }: Settings<"exa">,
	key: string,
	{ text, recent, sites }: Query,
	signal?: AbortSignal,
): Promise<readonly Result[]> {
	const maxAgeHours = type === "lite" ? undefined : MAX_AGE[freshPages];

	const body = {
		query: text,
		type,
		numResults: results,
		contents: { highlights: true, ...(maxAgeHours === undefined ? {} : { maxAgeHours }) },
		...(sites === undefined || sites.length === 0 ? {} : { includeDomains: sites }),
		...(recent === undefined
			? {}
			: { startPublishedDate: new Date(Date.now() - DAYS[recent] * 86_400_000).toISOString() }),
	};

	const answer = await ask(
		"https://api.exa.ai/search",
		{
			method: "POST",
			headers: { "content-type": "application/json", "x-api-key": key },
			body: JSON.stringify(body),
		},
		{
			signal,
			timeoutMs: type.startsWith("deep") ? DEEP_TIMEOUT_MS : TIMEOUT_MS,
			refused: (status) => status === 401 || status === 403,
		},
	);

	return listIn(answer["results"]).map((row) =>
		result(row["title"], row["url"], listIn(row["highlights"]), row["publishedDate"]),
	);
}

const SAFE = { off: "0", moderate: "1", strict: "2" } as const;
/** SearXNG knows no week. */
const TIME_RANGE = { day: "day", week: "month", month: "month", year: "year" } as const;

async function searxng(
	{ address, categories, language, safeSearch }: Settings<"searxng">,
	query: Query,
	signal?: AbortSignal,
): Promise<readonly Result[]> {
	const params = new URLSearchParams({
		q: withSites(query),
		format: "json",
		categories: categories.replace(/\s*,\s*/g, ","),
		language,
		safesearch: SAFE[safeSearch],
		...(query.recent === undefined ? {} : { time_range: TIME_RANGE[query.recent] }),
	});

	const answer = await ask(
		`${address.replace(/\/+$/, "")}/search?${params.toString()}`,
		{ headers: { accept: "application/json" } },
		{ signal, refused: () => false, noJson: (status) => status === 403 },
	);

	const rows = listIn(answer["results"]);

	if (rows.length === 0 && listIn(answer["unresponsive_engines"]).length > 0) {
		throw new SearchError("no-answer", "none of its search engines answered");
	}

	return rows.slice(0, 20).map((row) => result(row["title"], row["url"], [row["content"]], row["publishedDate"]));
}

interface Asking {
	readonly signal: AbortSignal | undefined;
	readonly timeoutMs?: number;
	/** Whether an answer means that the key isn't good. */
	readonly refused: (status: number, body: string) => boolean;
	/** Whether it means that SearXNG doesn't give JSON. */
	readonly noJson?: (status: number) => boolean;
}

async function ask(url: string, init: RequestInit, { signal, timeoutMs, refused, noJson }: Asking): Promise<Json> {
	const timeout = AbortSignal.timeout(timeoutMs ?? TIMEOUT_MS);
	let status: number;
	let body: string;

	try {
		// A redirect would carry the key to wherever it leads.
		const response = await fetch(url, {
			...init,
			redirect: "error",
			signal: signal === undefined ? timeout : AbortSignal.any([signal, timeout]),
		});

		status = response.status;
		body = await response.text();
	} catch (error) {
		signal?.throwIfAborted();
		throw new SearchError("no-answer", error instanceof Error ? error.message : String(error));
	}

	if (status >= 200 && status < 300) {
		try {
			return JSON.parse(body) as Json;
		} catch {
			throw new SearchError("no-json", "its answer is not JSON");
		}
	}

	throw new SearchError(whyOf(status, body), `HTTP ${String(status)}`);

	function whyOf(code: number, text: string): Failed["why"] {
		if (code === 402 || code === 429) {
			return "limit";
		}

		if (refused(code, text)) {
			return "key";
		}

		return noJson?.(code) === true ? "no-json" : "no-answer";
	}
}

function withSites({ text, sites = [] }: Query): string {
	const only = sites.map((site) => `site:${site}`).join(" OR ");

	return `${text.slice(0, QUERY_MAX - only.length)} ${only}`.trim();
}

const listIn = (value: unknown): readonly Json[] => (Array.isArray(value) ? (value as readonly Json[]) : []);

function result(title: unknown, url: unknown, texts: readonly unknown[], date: unknown): Result {
	const address = typeof url === "string" ? url : "";
	const day = typeof date === "string" ? /^\d{4}-\d{2}-\d{2}/.exec(date)?.[0] : undefined;

	return {
		title: typeof title === "string" && title !== "" ? title : address,
		url: address,
		snippet: texts
			.filter((text): text is string => typeof text === "string" && text !== "")
			.join(" … ")
			.slice(0, SNIPPET_MAX),
		...(day === undefined ? {} : { date: day }),
	};
}
