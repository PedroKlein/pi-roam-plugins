// The page's end of the view socket (`server.ts`): connected while the pane shows, again after each close, a fresh
// signed address per attempt. It tells the pane each frame and the page's address, and sends the person's input
// while they drive.

/** What the view tells the pane. */
export interface LiveEvents {
	readonly onFrame: (src: string) => void;
	readonly onAddress: (url: string) => void;
	readonly onConnected: (connected: boolean) => void;
}

/** A key event as the view reads it. */
export interface KeyLike {
	readonly key: string;
	readonly code: string;
	readonly keyCode: number;
	readonly altKey: boolean;
	readonly ctrlKey: boolean;
	readonly metaKey: boolean;
	readonly shiftKey: boolean;
}

/** The page's size as the frames say it, for mapping a point on the view to the page. */
interface Device {
	readonly width: number;
	readonly height: number;
}

const AGAIN_MS = 2000;

/** A session's live view (see the file's head). */
export class LiveView {
	readonly #watch: () => Promise<string | undefined>;
	readonly #events: LiveEvents;
	#socket: WebSocket | undefined;
	#timer: ReturnType<typeof setTimeout> | undefined;
	#stopped = true;
	#device: Device = { width: 1280, height: 720 };

	/** `watch` answers the socket's address, or nothing when it was refused this time. */
	constructor(watch: () => Promise<string | undefined>, events: LiveEvents) {
		this.#watch = watch;
		this.#events = events;
	}

	start(): void {
		this.#stopped = false;
		void this.#connect();
	}

	stop(): void {
		this.#stopped = true;
		clearTimeout(this.#timer);
		this.#socket?.close();
		this.#socket = undefined;
	}

	/**
	 * A mouse event at (`clientX`, `clientY`) on `frame`, the drawn frame: mapped by the frame's own size, the page's
	 * viewport (the frames' metadata may say a size the capture isn't), drawn contained from its top left corner.
	 */
	mouse(eventType: string, at: { clientX: number; clientY: number }, frame: HTMLImageElement, extra: object): void {
		const box = frame.getBoundingClientRect();
		const width = frame.naturalWidth || this.#device.width;
		const height = frame.naturalHeight || this.#device.height;
		const scale = Math.min(box.width / width, box.height / height);

		this.#send({
			type: "input_mouse",
			eventType,
			x: Math.round((at.clientX - box.left) / scale),
			y: Math.round((at.clientY - box.top) / scale),
			...extra,
		});
	}

	/**
	 * A key going down or up: its key code makes the page act on keys that type nothing (Backspace, arrows, Tab), and
	 * `modifiers` is the DevTools bit set (Alt 1, Ctrl 2, Meta 4, Shift 8).
	 */
	key(eventType: "keyDown" | "keyUp", event: KeyLike): void {
		const modifiers =
			(event.altKey ? 1 : 0) + (event.ctrlKey ? 2 : 0) + (event.metaKey ? 4 : 0) + (event.shiftKey ? 8 : 0);

		const typed = eventType === "keyDown" && !event.ctrlKey && !event.metaKey ? textOf(event.key) : {};

		this.#send({
			type: "input_keyboard",
			eventType,
			key: event.key,
			code: event.code,
			windowsVirtualKeyCode: event.keyCode,
			modifiers,
			...typed,
		});
	}

	/** Text that arrived without its keys (a paste, an input method): typed into the page as it is. */
	text(text: string): void {
		if (text !== "") {
			this.#send({ type: "input_keyboard", eventType: "char", text });
		}
	}

	#send(message: object): void {
		if (this.#socket?.readyState === WebSocket.OPEN) {
			this.#socket.send(JSON.stringify(message));
		}
	}

	async #connect(): Promise<void> {
		const url = await this.#watch();

		if (this.#stopped) {
			return;
		}

		if (url === undefined) {
			this.#again();

			return;
		}

		const socket = new WebSocket(socketUrl(url));
		this.#socket = socket;

		socket.onopen = () => {
			this.#events.onConnected(true);
			socket.send(JSON.stringify({ type: "config", maxFps: 15 }));
		};

		socket.onmessage = (event) => {
			this.#heard(parsed(event.data));
		};

		socket.onclose = () => {
			this.#events.onConnected(false);

			if (this.#socket === socket) {
				this.#socket = undefined;
				this.#again();
			}
		};
	}

	#again(): void {
		if (!this.#stopped) {
			this.#timer = setTimeout(() => void this.#connect(), AGAIN_MS);
		}
	}

	#heard(message: Record<string, unknown> | undefined): void {
		switch (message?.["type"]) {
			case "frame":
				this.#device = sizeOf(message["metadata"]) ?? this.#device;
				this.#events.onFrame(`data:image/jpeg;base64,${String(message["data"])}`);
				break;
			case "url":
				if (typeof message["url"] === "string") {
					this.#events.onAddress(message["url"]);
				}

				break;
			case "tabs":
				this.#events.onAddress(activeUrl(message["tabs"]) ?? "");
				break;
			default:
				break;
		}
	}
}

/** The socket's address for `url` as `watch` answers it: a path of the page's own origin, or a whole address. */
function socketUrl(url: string): string {
	if (/^wss?:\/\//.test(url)) {
		return url;
	}

	if (/^https?:\/\//.test(url)) {
		return url.replace(/^http/, "ws");
	}

	return `${location.protocol === "https:" ? "wss" : "ws"}://${location.host}${url}`;
}

function parsed(data: unknown): Record<string, unknown> | undefined {
	try {
		const value: unknown = JSON.parse(String(data));

		return typeof value === "object" && value !== null ? (value as Record<string, unknown>) : undefined;
	} catch {
		return undefined;
	}
}

function sizeOf(metadata: unknown): Device | undefined {
	if (typeof metadata !== "object" || metadata === null) {
		return undefined;
	}

	const { deviceWidth, deviceHeight } = metadata as { deviceWidth?: unknown; deviceHeight?: unknown };

	return typeof deviceWidth === "number" && typeof deviceHeight === "number"
		? { width: deviceWidth, height: deviceHeight }
		: undefined;
}

function activeUrl(tabs: unknown): string | undefined {
	if (!Array.isArray(tabs)) {
		return undefined;
	}

	const active = (tabs as { active?: unknown; url?: unknown }[]).find((tab) => tab.active === true);

	return typeof active?.url === "string" ? active.url : undefined;
}

/** The text a key types: a character, Enter's carriage return; none for the others. */
function textOf(key: string): { text?: string } {
	if (key === "Enter") {
		return { text: "\r" };
	}

	return key.length === 1 ? { text: key } : {};
}
