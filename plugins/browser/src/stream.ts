// A session's live view on the server: agent-browser's stream for the session's browser (a WebSocket on localhost),
// relayed to a page's view socket. Only the picture and the page's address go to the page: the stream also carries the
// agents' commands, with what they type. The page's input reaches the browser only while its person drives it.
import { changeBrowser } from "./browsers.ts";
import { localBrowser, NotInstalled, readDialog } from "./local-browser.ts";

/** The view socket as the relay uses it (Chord's `WebSocketHandle`, `ws`'s socket). */
export interface PageSocket {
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

const VIEW_TYPES = new Set(["frame", "status", "tabs", "url"]);
const PAGE_TYPES = new Set(["config", "ack"]);
const INPUT_TYPES = new Set(["input_mouse", "input_keyboard", "input_touch"]);
const INPUT_SETTLES_MS = 200;

/** Relays session `session`'s stream to `page` until either closes; input passes only while `driving()`. */
export async function relay(page: PageSocket, session: string, driving: () => boolean): Promise<void> {
	let port: number;
	const left = new AbortController();

	page.once("close", () => {
		left.abort();
	});

	try {
		port = await streamPort(session);
	} catch (error) {
		page.close(error instanceof NotInstalled ? CLOSE_NOT_INSTALLED : CLOSE_AGAIN, "no stream");

		return;
	}

	if (left.signal.aborted) {
		return;
	}

	const stream = new WebSocket(`ws://127.0.0.1:${String(port)}`);
	let closed = false;
	let looking: ReturnType<typeof setTimeout> | undefined;
	let running = false;

	const lookForDialog = (after: number) => {
		clearTimeout(looking);
		looking = setTimeout(() => void readDialog(session).catch(() => undefined), after);
	};

	const end = () => {
		if (closed) {
			return;
		}

		closed = true;
		clearTimeout(looking);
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

		if (message.type === "status") {
			const now = message["connected"] === true;

			if (now && !running) {
				lookForDialog(0);
			}

			running = now;

			if (!now) {
				// Asking a browser that just closed would start it again.
				clearTimeout(looking);
				changeBrowser(session, { dialog: null });
			}
		}

		if (message.type === "result" && changesDialog(message["data"])) {
			lookForDialog(0);
		}
	});

	stream.addEventListener("close", end);
	stream.addEventListener("error", end);
	page.once("close", end);

	page.on("message", (data) => {
		const text = textOf(data);
		const type = messageOf(text)?.type;

		if (stream.readyState !== WebSocket.OPEN || type === undefined) {
			return;
		}

		if (PAGE_TYPES.has(type)) {
			stream.send(text);
		} else if (INPUT_TYPES.has(type) && driving()) {
			stream.send(text);
			lookForDialog(INPUT_SETTLES_MS);
		}
	});
}

async function streamPort(session: string): Promise<number> {
	const { port } = await localBrowser(session, ["stream", "status"]);

	if (typeof port !== "number" || port <= 0) {
		throw new Error("agent-browser stream status: no port");
	}

	return port;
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
