// The browser a person uses, reached by its remote debugging (Chrome's and Edge's chrome://inspect switch): the cookies
// it would send to a few sites, and nothing else of it is kept. Each connection may ask the person in that browser first.

import { PluginError } from "@earendil-works/pi-roam/v1";
import { browserPlugin } from "../plugin.ts";

/** A cookie as the browser keeps it, in the shape agent-browser's `state load` takes. */
export interface Cookie {
	readonly name: string;
	readonly value: string;
	readonly domain: string;
	readonly path: string;
	readonly expires: number;
	readonly httpOnly: boolean;
	readonly secure: boolean;
	readonly sameSite?: "Strict" | "Lax" | "None";
}

/** What was copied: the browser's name and the cookies for the sites. */
export interface Copied {
	readonly from: string;
	readonly cookies: readonly Cookie[];
}

const DEFAULT_PORT = 9222;
// The person may first have to allow the connection in their browser.
const ALLOW_MS = 60_000;
const CALL_MS = 10_000;

/** The cookies the browser on `port` of this machine would send to `sites`. */
export async function cookiesFor(sites: readonly string[]): Promise<Copied> {
	const socket = await connect(await browserAddress(debugPort()));

	try {
		const call = caller(socket);
		const { product } = (await call("Browser.getVersion")) as { product?: string };

		const { targetInfos } = (await call("Target.getTargets")) as {
			targetInfos: { targetId: string; type: string }[];
		};

		const page = targetInfos.find(({ type }) => type === "page");

		if (page === undefined) {
			throw failure("no-page", "browser: open a tab in your browser first, then ask again");
		}

		const { sessionId } = (await call("Target.attachToTarget", { targetId: page.targetId, flatten: true })) as {
			sessionId: string;
		};

		try {
			// Asked for a site's address, it leaves out the cookies of the site's other paths: ask for all, keep the sites'.
			const { cookies } = (await call("Storage.getCookies", {}, sessionId)) as { cookies: RawCookie[] };
			const theirs = cookies.filter(({ domain }) => sites.some((site) => isFor(domain, site.toLowerCase())));

			return { from: nameOf(product ?? ""), cookies: theirs.map(cookieOf) };
		} finally {
			await call("Target.detachFromTarget", { sessionId }).catch(() => undefined);
		}
	} finally {
		socket.close();
	}
}

interface RawCookie {
	name: string;
	value: string;
	domain: string;
	path: string;
	expires: number;
	httpOnly: boolean;
	secure: boolean;
	session?: boolean;
	sameSite?: string;
}

/** Whether a cookie of `domain` goes to `site`: its own, or one of a domain above it (`.example.com`). */
function isFor(domain: string, site: string): boolean {
	return domain.startsWith(".") ? `.${site}`.endsWith(domain) : domain === site;
}

function cookieOf({ name, value, domain, path, expires, httpOnly, secure, session, sameSite }: RawCookie): Cookie {
	return {
		name,
		value,
		domain,
		path,
		expires: session === true ? -1 : expires,
		httpOnly,
		secure,
		...(sameSite === "Strict" || sameSite === "Lax" || sameSite === "None" ? { sameSite } : {}),
	};
}

// The port can be moved for a browser started with another `--remote-debugging-port`.
function debugPort(): number {
	const port = Number(process.env["PI_BROWSER_DEBUG_PORT"]);

	return Number.isInteger(port) && port > 0 ? port : DEFAULT_PORT;
}

/**
 * The browser's WebSocket address: a browser started with `--remote-debugging-port` tells it; one whose person turned
 * remote debugging on in chrome://inspect tells nothing and answers at its bare path.
 */
async function browserAddress(port: number): Promise<string> {
	const base = `127.0.0.1:${String(port)}`;
	let told: Response;

	try {
		told = await fetch(`http://${base}/json/version`, { signal: AbortSignal.timeout(CALL_MS) });
	} catch {
		throw failure(
			"not-reachable",
			`browser: no browser lets itself be reached on port ${String(port)}. Ask the person to turn on remote ` +
				"debugging in it (edge://inspect/#remote-debugging in Edge, chrome://inspect/#remote-debugging in Chrome).",
		);
	}

	if (told.ok) {
		const { webSocketDebuggerUrl } = (await told.json()) as { webSocketDebuggerUrl?: unknown };

		if (typeof webSocketDebuggerUrl === "string") {
			return webSocketDebuggerUrl;
		}
	}

	return `ws://${base}/devtools/browser`;
}

async function connect(address: string): Promise<WebSocket> {
	const socket = new WebSocket(address);
	const { promise, resolve, reject } = Promise.withResolvers<WebSocket>();

	const timer = setTimeout(() => {
		socket.close();
		reject(failure("not-allowed", "browser: the person didn't allow the connection in their browser in time"));
	}, ALLOW_MS);

	socket.addEventListener("open", () => {
		clearTimeout(timer);
		resolve(socket);
	});

	socket.addEventListener("close", () => {
		clearTimeout(timer);
		reject(failure("not-allowed", "browser: their browser refused the connection"));
	});

	return promise;
}

type Call = (method: string, params?: Record<string, unknown>, sessionId?: string) => Promise<unknown>;

function caller(socket: WebSocket): Call {
	let next = 0;
	const waiting = new Map<number, { resolve: (value: unknown) => void; reject: (error: Error) => void }>();

	socket.addEventListener("message", (event) => {
		if (typeof event.data !== "string") {
			return;
		}

		const message = JSON.parse(event.data) as { id?: number; result?: unknown; error?: { message?: string } };
		const call = message.id === undefined ? undefined : waiting.get(message.id);

		if (call === undefined) {
			return;
		}

		waiting.delete(message.id ?? 0);

		if (message.error === undefined) {
			call.resolve(message.result);
		} else {
			call.reject(failure("refused", `browser: ${message.error.message ?? "their browser refused"}`));
		}
	});

	return async (method, params = {}, sessionId) => {
		next += 1;
		const id = next;
		const { promise, resolve, reject } = Promise.withResolvers<unknown>();
		waiting.set(id, { resolve, reject });
		socket.send(JSON.stringify({ id, method, params, ...(sessionId === undefined ? {} : { sessionId }) }));

		return Promise.race([
			promise,
			new Promise<never>((_resolve, late) => {
				setTimeout(() => {
					late(failure("no-answer", `browser: their browser didn't answer ${method}`));
				}, CALL_MS).unref();
			}),
		]);
	};
}

/** `Edg/159.0…` as `Microsoft Edge`, `Chrome/158…` as `Chrome`. */
function nameOf(product: string): string {
	if (product.startsWith("Edg/")) {
		return "Microsoft Edge";
	}

	const name = product.split("/")[0] ?? "";

	return name === "" ? "your browser" : name;
}

function failure(id: string, message: string): PluginError {
	return new PluginError(browserPlugin.id(id), message);
}
