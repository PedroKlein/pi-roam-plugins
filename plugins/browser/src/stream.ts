// A session's live view on the server: agent-browser's stream for the session's browser (a WebSocket on localhost),
// relayed to a page's view socket. The stream's messages go to the page as they are; the page's input reaches the
// browser only while its person drives it.
import { execFile } from "node:child_process";
import { browserSession } from "./agent-browser.ts";

/** The view socket as the relay uses it (Chord's `WebSocketHandle`, `ws`'s socket). */
export interface PageSocket {
	send(data: string): void;
	close(code?: number, reason?: string): void;
	on(event: "message", listener: (data: unknown) => void): void;
	once(event: "close", listener: () => void): void;
}

/** The stream ended or couldn't be reached: the page connects again. */
export const CLOSE_AGAIN = 4000;

const SHELL = process.env["SHELL"] ?? "/bin/zsh";
const PAGE_TYPES = new Set(["config", "ack"]);
const INPUT_TYPES = new Set(["input_mouse", "input_keyboard", "input_touch"]);

/** Relays session `session`'s stream to `page` until either closes; input passes only while `driving()`. */
export async function relay(page: PageSocket, session: string, driving: () => boolean): Promise<void> {
	let port: number;

	try {
		port = await streamPort(session);
	} catch {
		page.close(CLOSE_AGAIN, "no stream");

		return;
	}

	const stream = new WebSocket(`ws://127.0.0.1:${String(port)}`);
	let closed = false;

	const end = () => {
		if (closed) {
			return;
		}

		closed = true;
		stream.close();
		page.close(CLOSE_AGAIN, "stream ended");
	};

	stream.addEventListener("message", (event) => {
		if (typeof event.data === "string") {
			page.send(event.data);
		}
	});

	stream.addEventListener("close", end);
	stream.addEventListener("error", end);
	page.once("close", end);

	page.on("message", (data) => {
		const text = textOf(data);
		const type = typeOf(text);

		if (stream.readyState !== WebSocket.OPEN || type === undefined) {
			return;
		}

		if (PAGE_TYPES.has(type) || (INPUT_TYPES.has(type) && driving())) {
			stream.send(text);
		}
	});
}

/**
 * Sizes session `session`'s browser window to `width` × `height` CSS pixels, at once and without relaunching it: the
 * pane asks for its own shape, so the page fills it.
 */
export async function setViewport(session: string, width: number, height: number): Promise<void> {
	await cli(session, ["set", "viewport", String(width), String(height)]);
}

async function streamPort(session: string): Promise<number> {
	const stdout = await cli(session, ["stream", "status"]);
	const port = portOf(stdout);

	if (port === undefined) {
		throw new Error(`agent-browser stream status: ${stdout}`);
	}

	return port;
}

/** agent-browser in session `session`'s browser, through the person's login shell (their PATH): its stdout. */
async function cli(session: string, args: readonly string[]): Promise<string> {
	const { promise, resolve, reject } = Promise.withResolvers<string>();

	execFile(
		SHELL,
		["-lc", 'exec agent-browser "$@"', "agent-browser", "--session", browserSession(session), "--json", ...args],
		{ timeout: 30_000 },
		(error, stdout) => {
			if (error === null) {
				resolve(stdout);
			} else {
				reject(error);
			}
		},
	);

	return promise;
}

function portOf(stdout: string): number | undefined {
	try {
		const answer = JSON.parse(stdout.trim().split("\n").at(-1) ?? "") as { data?: { port?: unknown } };
		const port = answer.data?.port;

		return typeof port === "number" && port > 0 ? port : undefined;
	} catch {
		return undefined;
	}
}

function textOf(data: unknown): string {
	if (typeof data === "string") {
		return data;
	}

	return data instanceof Buffer ? data.toString("utf8") : "";
}

function typeOf(text: string): string | undefined {
	try {
		const value: unknown = JSON.parse(text);

		return typeof value === "object" && value !== null && "type" in value && typeof value.type === "string"
			? value.type
			: undefined;
	} catch {
		return undefined;
	}
}
