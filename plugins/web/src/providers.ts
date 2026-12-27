// The search providers: what each can be set to, what it starts with and what a search costs. Shared by every facet.
import { bool, int, lit, obj, oneOf, type Static, str, union } from "@earendil-works/pi-roam/v1";

const SafeSearch = oneOf("off", "moderate", "strict");
const Short = str({ max: 40 });

const Brave = obj({
	use: lit("brave"),
	country: Short,
	language: Short,
	safeSearch: SafeSearch,
	extraSnippets: bool(),
});

const Exa = obj({
	use: lit("exa"),
	type: oneOf("auto", "lite", "deep-lite", "deep"),
	results: int({ min: 1, max: 50 }),
	freshPages: oneOf("when-needed", "always", "never"),
});

const Searxng = obj({
	use: lit("searxng"),
	address: str({ min: 1, max: 500, pattern: "^https?://[^\\s?#]+$" }),
	categories: str({ max: 200 }),
	language: Short,
	safeSearch: SafeSearch,
});

export const Provider = union([Brave, Exa, Searxng]);

/** One provider with its settings, as `web.json` holds it. */
export type Provider = Static<typeof Provider>;

export const PROVIDER_IDS = ["brave", "exa", "searxng"] as const;

export const ProviderId = oneOf(...PROVIDER_IDS);

export type ProviderId = Static<typeof ProviderId>;

/** Whether `name` is a provider this version knows. */
export const isProviderId = (name: unknown): name is ProviderId => (PROVIDER_IDS as readonly unknown[]).includes(name);

/** What each provider starts with. */
export const FIRST_SETTINGS = {
	brave: { use: "brave", country: "ALL", language: "en", safeSearch: "moderate", extraSnippets: true },
	exa: { use: "exa", type: "auto", results: 10, freshPages: "when-needed" },
	searxng: {
		use: "searxng",
		address: "http://localhost:8888",
		categories: "general",
		language: "en",
		safeSearch: "moderate",
	},
} as const satisfies { readonly [Id in ProviderId]: Extract<Provider, { use: Id }> };

/** The providers' own names. */
export const PROVIDER_NAMES = { brave: "Brave", exa: "Exa", searxng: "SearXNG" } as const satisfies Record<
	ProviderId,
	string
>;

/** Whether `provider` works only with an API key. */
export const needsKey = (provider: ProviderId): boolean => provider !== "searxng";

/** The credit a provider gives each month, in thousandths of a dollar. */
export const MONTHLY_CREDIT: Readonly<Record<ProviderId, number>> = { brave: 5000, exa: 10_000, searxng: 0 };

const EXA_PRICE = { lite: 4, auto: 7, "deep-lite": 12, deep: 12 } as const;

/** How many results Exa's price includes. */
const EXA_INCLUDED = 10;

/** What one search costs, in thousandths of a dollar, which is dollars per 1,000 searches. */
export function priceOf(provider: Provider): number {
	switch (provider.use) {
		case "brave":
			return 5;
		case "exa":
			return EXA_PRICE[provider.type] + Math.max(0, provider.results - EXA_INCLUDED);
		case "searxng":
			return 0;
	}
}
