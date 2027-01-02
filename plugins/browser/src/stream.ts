// A session's live view on the server: agent-browser's stream for the session's browser (a WebSocket on localhost),
// relayed to a page's view socket. Only the picture goes to the page: the stream also carries the agents' commands,
// with what they type. What it tells of the tabs, the page's errors and the end of the browser is kept in
// `browsers.ts`. The page's input reaches the browser only while its person drives it.
import type { Static } from "@earendil-works/pi-roam/v1";
import type { TabRow } from "../contract.ts";
import { asText, tabsOf } from "./agent-browser.ts";
import { addStep, browserClosed, browserState, changeBrowser, setTabs } from "./browsers.ts";
import { localBrowser, NotInstalled, readDialog, readTitle } from "./local-browser.ts";
import { sizeOfWidth } from "./sizes.ts";

/** The view socket as the relay uses it (Chord's `WebSocketHandle`, `ws`'s socket). */
export interface PageSocket {
	readonly readyState: number;
	readonly OPEN: number;
	send(data: string): void;
	close(code?: number, reason?: string): void;
	on(event: "message", listener: (data: unknown) => void): void;
	once(event: "close", listener: () => void): void;
}

/** The stream ended or couldn't be reached: the page connects again. */
const CLOSE_AGAIN = 4000;
/** The session or its reader is gone. */
export const CLOSE_GONE = 4001;
/** agent-browser isn't installed: `live-view.ts` reads this code. */
const CLOSE_NOT_INSTALLED = 4002;

// The page acknowledges each picture, so a slow connection skips pictures instead of showing old ones late.
const STREAM = "?maxFps=15&pacing=ack";
const VIEW_TYPES = new Set(["frame", "status"]);
const INPUT_TYPES = new Set(["input_mouse", "input_keyboard"]);
const INPUT_SETTLES_MS = 200;
const ERROR_AFTER_MS = 300;
const TITLE_AFTER_MS = 300;
const TITLE_AGAIN_MS = 1500;

/** Relays browser `browser`'s stream to `page` until either closes; input passes only while `driving()`. */
export async function relay(page: PageSocket, browser: string, driving: () => boolean): Promise<void> {
	let port: number;

	try {
		port = await streamPort(browser);
	} catch (error) {
		page.close(error instanceof NotInstalled ? CLOSE_NOT_INSTALLED : CLOSE_AGAIN, "no stream");

		return;
	}

	if (page.readyState !== page.OPEN) {
		return;
	}

	const stream = new WebSocket(`ws://127.0.0.1:${String(port)}/${STREAM}`);
	let closed = false;
	let looking: ReturnType<typeof setTimeout> | undefined;
	let titles: ReturnType<typeof setTimeout>[] = [];
	let running = false;
	let pages = "";

	// Asking a browser that just closed would start it again.
	const stopLooking = () => {
		clearTimeout(looking);
		titles.forEach(clearTimeout);
	};

	const lookForTitle = () => {
		titles.forEach(clearTimeout);

		titles = [TITLE_AFTER_MS, TITLE_AGAIN_MS].map((after) =>
			setTimeout(() => void readTitle(browser).catch(() => undefined), after),
		);
	};

	const lookForDialog = (after: number) => {
		clearTimeout(looking);
		looking = setTimeout(() => void readDialog(browser).catch(() => undefined), after);
	};

	const end = () => {
		if (closed) {
			return;
		}

		closed = true;
		stopLooking();
		stream.close();
		page.close(CLOSE_AGAIN, "stream ended");
	};

	stream.addEventListener("message", (event) => {
		if (typeof event.data !== "string") {
			return;
		}

		const message = messageOf(event.data);

		if (message === undefined) {
			return;
		}

		if (VIEW_TYPES.has(message.type)) {
			page.send(event.data);
		}

		switch (message.type) {
			case "status": {
				const now = message["connected"] === true;

				if (now) {
					const size = sizeOfWidth(message["viewportWidth"]) ?? browserState(browser).size;
					changeBrowser(browser, { size, closed: null });
				}

				if (now && !running) {
					lookForDialog(0);
					lookForTitle();
				}

				if (!now && running) {
					stopLooking();
					browserClosed(browser, false);
				}

				running = now;
				break;
			}

			case "tabs": {
				const told = tabsOf(message["tabs"]);
				const now = pagesOf(told);

				if (running && now !== pages) {
					pages = now;
					setTabs(browser, told);
					lookForTitle();
				}

				break;
			}

			case "url":
				lookForTitle();
				break;
			case "page_error":
				// The click that made an error is told after it: let that step come first.
				setTimeout(() => {
					addStep(browser, { kind: "error", label: firstLine(asText(message["text"])) });
				}, ERROR_AFTER_MS);

				break;
			case "result":
				if (changesDialog(message["data"])) {
					lookForDialog(0);
				}

				break;
			default:
				break;
		}
	});

	stream.addEventListener("close", end);
	stream.addEventListener("error", end);
	page.once("close", end);

	page.on("message", (data) => {
		const text = textOf(data);
		const message = messageOf(text);

		if (stream.readyState !== WebSocket.OPEN || message === undefined) {
			return;
		}

		if (message.type === "ack") {
			stream.send(text);
		} else if (INPUT_TYPES.has(message.type) && driving()) {
			stream.send(text);

			if (message["eventType"] !== "mouseMoved") {
				lookForDialog(INPUT_SETTLES_MS);
			}
		}
	});
}

async function streamPort(browser: string): Promise<number> {
	const { port } = await localBrowser(browser, ["stream", "status"]);

	if (typeof port !== "number" || port <= 0) {
		throw new Error("agent-browser stream status: no port");
	}

	return port;
}

/** Which pages `tabs` show, to tell a change of them from a repeat. */
function pagesOf(tabs: readonly Static<typeof TabRow>[]): string {
	return JSON.stringify(tabs.map(({ tab, url, active }) => [tab, url, active]));
}

function firstLine(text: string): string {
	return (text.split("\n")[0] ?? "").slice(0, 200);
}

/** Whether a command opened or answered a dialog; not one that only read it, as `readDialog` does. */
function changesDialog(data: unknown): boolean {
	return typeof data === "object" && data !== null && ("dialogOpened" in data || "handled" in data);
}

function textOf(data: unknown): string {
	if (typeof data === "string") {
		return data;
	}

	return data instanceof Buffer ? data.toString("utf8") : "";
}

function messageOf(text: string): (Record<string, unknown> & { type: string }) | undefined {
	try {
		const value: unknown = JSON.parse(text);

		return typeof value === "object" && value !== null && "type" in value && typeof value.type === "string"
			? { ...value, type: value.type }
			: undefined;
	} catch {
		return undefined;
	}
}
