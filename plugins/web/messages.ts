// Every text a person reads.
import { formatNumber, formatTime } from "@earendil-works/pi-roam/v1";
import { webPlugin } from "./plugin.ts";

const DAY = { day: "numeric", month: "long" } as const;
const DAY_AND_YEAR = { ...DAY, year: "numeric" } as const;
const TIME = { hour: "numeric", minute: "2-digit" } as const;

const results = (count: number): string => (count === 1 ? "1 result" : `${formatNumber(count)} results`);

const dollars = (thousandths: number): string =>
	`$${thousandths < 10_000 ? (thousandths / 1000).toFixed(2) : String(Math.round(thousandths / 1000))}`;

/** A list in words: `Exa and SearXNG`. */
const listed = (names: readonly string[]): string => new Intl.ListFormat("en", { type: "conjunction" }).format(names);

const isToday = (at: number): boolean => new Date(at).toDateString() === new Date().toDateString();

export const messages = webPlugin.messages({
	en: {
		web: "Web",
		tickSee: "See the settings",
		tickUse: "Search the web and read pages",
		tickEdit: "Change the settings and keys",
		tickFile: "Choose the settings file",
		hidden: "Off here: agents here and below can’t search the web or read pages.",
		loading: "Loading…",

		sources: "Sources",
		addLabel: "Search the web, or paste a link",
		add: "Add",
		youAdded: "You added",
		inAnswer: "In the answer",
		notUsed: "Read, not used",
		droppedByYou: "Dropped by you",
		notRead: "Found, not read",
		show: "Show",
		hide: "Hide",
		nextMessage: "Pi gets it with your next message",
		drop: "Drop",
		useAgain: "Use again",
		readIt: "Read it",
		asked: "Asked",
		remove: "Remove",
		actOn: (act: string, title: string) => `${act}: ${title}`,
		sourceDate: (day: string) => {
			const date = new Date(`${day}T12:00:00`);

			return formatTime(date, date.getFullYear() === new Date().getFullYear() ? DAY : DAY_AND_YEAR);
		},
		quoted: (text: string) => `“${text}”`,
		under: (heading: string) => `Under “${heading}”`,
		readAt: (at: number) =>
			`read ${isToday(at) ? "today" : formatTime(new Date(at), DAY)} at ${formatTime(new Date(at), TIME)}`,
		readAtAlone: (at: number) =>
			`Read ${isToday(at) ? "today" : formatTime(new Date(at), DAY)} at ${formatTime(new Date(at), TIME)}`,
		openPage: "Open the page",
		showInBrowser: "Show in Browser",
		noSources: "What agents find and read on the web in this session shows here.",
		showSource: (number: string) => `Show source ${number}`,

		searching: (query: string) => `Searching the web for “${query}”`,
		searched: (query: string) => `Searched the web for “${query}”`,
		searchFailed: (query: string) => `Couldn’t search the web for “${query}”`,
		resultsFrom: (count: number, provider: string) => `${results(count)} from ${provider}`,
		usedInstead: (failed: readonly string[], provider: string, count: number) =>
			`${listed(failed)} didn’t answer, so this used ${provider}. ${results(count)}`,
		notKept: "Its pages aren’t kept in this session",
		readingPages: (count: number) => (count === 1 ? "Reading a page" : `Reading ${String(count)} pages`),
		readPages: (count: number) => (count === 1 ? "Read 1 page" : `Read ${String(count)} pages`),
		couldNotRead: (address: string) => `Couldn’t read ${address}`,
		couldNotReadMany: (count: number) => `Couldn’t read ${String(count)} pages`,
		sites: (names: readonly string[], more: number) =>
			more === 0
				? names.join(", ")
				: `${names.join(", ")} and ${more === 1 ? "1 more site" : `${String(more)} more sites`}`,
		cited: "Checked a passage",
		citing: "Checking a passage",
		whySignIn: "It needs a sign-in",
		whyBlocked: "It blocks reading by programs",
		whyGone: "The page doesn’t exist",
		whyPrivate: "It is a private address, which the settings leave out",
		whyNotText: "It isn’t text",
		whyEmpty: "It has no text without a browser",
		whyNoAnswer: "The site didn’t answer",
		whyDropped: "You dropped it",

		signInTitle: "This page needs you to sign in",
		signInText: (address: string) =>
			`Pi wants to read ${address}. Sign in with Browser and it reads the page from there.`,
		signInFor: (purpose: string, site: string) =>
			`Pi wants ${purpose} on ${site}. Sign in with Browser and it reads the page from there.`,
		blockedTitle: "This page blocks reading",
		blockedText: (address: string) =>
			`Pi wants to read ${address}. Open it in Browser and it reads the page from there.`,
		blockedFor: (purpose: string, site: string) =>
			`Pi wants ${purpose} on ${site}. Open it in Browser and it reads the page from there.`,
		openInBrowser: "Open in Browser",
		goOnWithout: "Go on without it",
		openSession: "Open the session to use its Browser.",
		noBrowser: "Add the Browser plugin to open it here.",
		stoppedTitle: "Web search stopped",
		stopped: (failures: readonly string[]) => {
			if (failures.length === 0) {
				return "No search provider can be used here.";
			}

			return failures.length === 1
				? `${failures.join("")}, and there is no other provider to try.`
				: `${failures.join(". ")}. There is no other provider to try.`;
		},
		refusedKey: (provider: string) => `${provider} refused the key`,
		overLimit: (provider: string) => `${provider} is over its limit`,
		gaveNoJson: (provider: string) => `${provider} gives no JSON: allow it in its settings.yml`,
		gaveNoAnswer: (provider: string) => `${provider} didn’t answer`,
		changeKey: "Change the key",
		addProvider: "Add a provider",
		searchAgain: "Search again",
		goOnNoSearch: "Go on without searching",
		newKey: (provider: string) => `New ${provider} key`,
		save: "Save",
		cancel: "Cancel",
		settledBrowser: "Opened in Browser",
		settledAgain: "Web search works again",
		settledWithout: "Go on without it",

		providers: "Search providers",
		providersHint: "Tried from the top. The next one is used only when the one above it fails, and the chat says so.",
		close: "Close",
		noProviders: "Agents can’t search until you add a provider.",
		allAdded: "All of them are in the list.",
		addName: (name: string) => `Add ${name}`,
		moveName: (name: string) => `Move ${name}, use the arrow keys`,
		costBrave: "$5 per 1,000 searches, $5 free each month",
		costExa: (price: number) => `$${String(price)} per 1,000 searches, $10 free each month`,
		costExaFrom: "From $4 per 1,000 searches, $10 free each month",
		costSearxng: "Free, you run it",
		limitSearxng: "Google and others can block it for a while",
		needsKey: "Needs a key on this Pi. Skipped until then",
		apiKey: "API key",
		keySaved: "Saved in Roam",
		keyNone: "None on this Pi",
		replace: "Replace",
		addKey: "Add a key",
		country: "Country",
		language: "Language",
		safeSearch: "Safe search",
		extraSnippets: "More text per result",
		searchType: "Search type",
		results: "Results",
		freshPages: "Fetch pages again",
		address: "Address",
		categories: "Categories",
		any: "Any",
		off: "Off",
		moderate: "Moderate",
		strict: "Strict",
		typeAuto: "Auto, about 1 second",
		typeLite: "Lite, fastest and cheapest",
		typeDeepLite: "Deep lite, about 4 seconds",
		typeDeep: "Deep, up to 15 seconds",
		whenNeeded: "When needed",
		always: "Always",
		never: "Never",
		trySearch: "Try a search",
		trying: "Searching…",
		itWorks: (count: number, seconds: number) => `It works: ${results(count)} in ${seconds.toFixed(1)} seconds`,
		addKeyFirst: "Add a key first",
		moveUp: "Move up",
		reading: "Reading pages",
		offerBrowser: "Offer Browser when a page blocks reading or needs a sign-in",
		privateAddresses: "Read private addresses",
		privateHint: "localhost and your own network",
		thisMonth: "This month",
		noSearches: "No searches yet",
		used: (searches: number, cost: number, credit: number) => {
			const count = searches === 1 ? "1 search" : `${formatNumber(searches)} searches`;

			if (cost === 0) {
				return `${count}, free`;
			}

			return cost <= credit
				? `${count}, within the free credit`
				: `${count}, about ${dollars(cost - credit)} after the free credit`;
		},
		below: (place: string) => `Different below ${place}`,
		inOrder: ([first, ...others]: readonly string[]) => {
			if (first === undefined) {
				return "No provider";
			}

			return others.length === 0 ? `${first} only` : [first, ...others].join(", then ");
		},
		open: "Open",
		inRoam: "Keep in a file",
		file: "Settings file",
		fileSame: "This page and the file are the same settings. Change either one and the other follows.",
		fileWhere: "Where it is",
		filePlaceholder: "~/my-setup/web.json",
		fileUse: "Use this file",
		fileStop: "Stop using the file",
		fileNote: "API keys are never in it. They stay encrypted in Roam, so each machine needs its own.",
		fileUnknown: (names: readonly string[]) =>
			`This version doesn’t know ${listed(names)}, so it is skipped. It stays in the file.`,
		fileProblem: (why: string) => `The file can’t be used: ${why}. The last good settings stay until it can.`,
		fileRefused: (why: string) => `The file can’t be used: ${why}`,
		notAPath: "Give a full path to a .json file, such as ~/my-setup/web.json.",
		startsFrom: "It starts with the settings from above. API keys are its own: add them once it is made.",
	},
});
