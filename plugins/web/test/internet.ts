// The internet of the tests: a local server that is SearXNG and a few sites at once, and Brave's and Exa's APIs in
// place of the real ones, which cost money.
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";

export interface Page {
	readonly status?: number;
	readonly type?: string;
	readonly headers?: Readonly<Record<string, string>>;
	readonly body?: string;
}

interface Asked {
	readonly url: URL;
	readonly headers: Headers;
	readonly body: unknown;
}

export interface Internet {
	/** The address of the local server, which is SearXNG at `/search`. */
	readonly url: string;
	readonly pages: Map<string, Page>;
	/** What each provider answers next; Brave and Exa refuse until told. */
	readonly answers: { brave: () => Response | Promise<Response>; exa: () => Response; searxng: Page };
	/** What Brave and Exa were asked, in order. */
	readonly asked: Asked[];
	/** The paths the local server was asked for. */
	readonly visited: string[];
	readonly close: () => Promise<void>;
}

const REFUSED = (): Response => new Response("{}", { status: 401 });

/** `port` for sites with names of their own, which the pictures show. */
export async function internet({ port = 0 }: { readonly port?: number } = {}): Promise<Internet> {
	const pages = new Map<string, Page>();
	const asked: Asked[] = [];
	const visited: string[] = [];
	const answers: Internet["answers"] = { brave: REFUSED, exa: REFUSED, searxng: { status: 500 } };

	const server = createServer((request, response) => {
		const path = request.url ?? "/";
		visited.push(path);
		const page = path.startsWith("/search?") ? answers.searxng : (pages.get(path) ?? { status: 404 });

		response.writeHead(page.status ?? 200, {
			"content-type": page.type ?? "text/html; charset=utf-8",
			...page.headers,
		});

		response.end(page.body ?? "");
	});

	await new Promise<void>((resolve) => {
		server.listen(port, "127.0.0.1", resolve);
	});

	const real = globalThis.fetch;

	globalThis.fetch = async (input, init) => {
		const url = new URL(input instanceof Request ? input.url : input);
		const answer = { "api.search.brave.com": answers.brave, "api.exa.ai": answers.exa }[url.host];

		if (answer === undefined) {
			return real(input, init);
		}

		const body = typeof init?.body === "string" ? (JSON.parse(init.body) as unknown) : undefined;
		asked.push({ url, headers: new Headers(init?.headers), body });

		return Promise.resolve(answer());
	};

	return {
		url: `http://127.0.0.1:${String((server.address() as AddressInfo).port)}`,
		pages,
		answers,
		asked,
		visited,
		close: async () => {
			globalThis.fetch = real;
			server.closeAllConnections();

			await new Promise((resolve) => {
				server.close(resolve);
			});
		},
	};
}

export const braveFinds =
	(...urls: readonly string[]) =>
	(): Response =>
		Response.json({
			web: {
				results: urls.map((url) => ({
					title: `About ${url}`,
					url,
					description: "What Brave says.",
					extra_snippets: ["And more."],
					page_age: "2026-12-02T10:00:00",
				})),
			},
		});

export const exaFinds =
	(...urls: readonly string[]) =>
	(): Response =>
		Response.json({
			results: urls.map((url) => ({
				title: `About ${url}`,
				url,
				highlights: ["What Exa says."],
				publishedDate: "2026-11-03T00:00:00.000Z",
			})),
		});

export const searxngFinds = (...urls: readonly string[]): Page => ({
	type: "application/json",
	body: JSON.stringify({
		results: urls.map((url) => ({ title: `About ${url}`, url, content: "What SearXNG says." })),
	}),
});
