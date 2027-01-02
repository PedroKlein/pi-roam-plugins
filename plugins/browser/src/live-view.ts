// The page's end of the view socket (`server.ts`): connected while the pane shows, again after each close, a fresh
// signed address per attempt. It keeps the last frame for `Screen` alone to follow, as up to 15 come each second, and
// sends the person's input while they drive.

/** Whether there is a browser to see: `off` when none runs, `missing` when agent-browser isn't installed,
 * `hidden` from this Viewer. */
export type LiveState = "connecting" | "on" | "off" | "missing" | "hidden";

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
const CLOSE_NOT_INSTALLED = 4002;
const COMPOSING_KEY_CODE = 229;
const KEY_CODES = { Tab: 9, Enter: 13, Escape: 27 } as const;
const NO_MODIFIERS = { altKey: false, ctrlKey: false, metaKey: false, shiftKey: false } as const;

/** Answers the socket's address, `null` when it is hidden from this person, or nothing when it was refused this time. */
type Watch = () => Promise<string | null | undefined>;

/** A session's live view (see the file's head). */
export class LiveView {
	readonly #watch: Watch;
	readonly #onState: (state: LiveState) => void;
	#socket: WebSocket | undefined;
	#timer: ReturnType<typeof setTimeout> | undefined;
	#stopped = true;
	#frame: string | undefined;
	#onFrame: (() => void) | undefined;
	#device: Device = { width: 1280, height: 720 };

	constructor(watch: Watch, onState: (state: LiveState) => void) {
		this.#watch = watch;
		this.#onState = onState;
	}

	/** The last frame, as an image's address; none while there is no browser to see. */
	readonly frame = (): string | undefined => this.#frame;

	/** Calls `onFrame` at each new frame, until the answer is called. */
	readonly follow = (onFrame: () => void): (() => void) => {
		this.#onFrame = onFrame;

		return () => {
			this.#onFrame = undefined;
		};
	};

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

	/**
	 * Text that arrived without its keys (a paste, an input method), a character per message, as the browser takes no
	 * more at once. A last line end is left out: in a one-line field it would send the form.
	 */
	text(text: string): void {
		for (const character of text.replace(/[\r\n]+$/, "").replaceAll(/\r?\n/g, "\r")) {
			this.#send({ type: "input_keyboard", eventType: "char", text: character });
		}
	}

	/** One of the keys a phone's keyboard lacks, pressed. */
	press(key: keyof typeof KEY_CODES): void {
		const pressed = { key, code: key, keyCode: KEY_CODES[key], ...NO_MODIFIERS };
		this.key("keyDown", pressed);
		this.key("keyUp", pressed);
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

		if (url === null) {
			this.#tell("hidden");
		}

		if (url === undefined || url === null) {
			this.#again();

			return;
		}

		const socket = new WebSocket(socketUrl(url));
		this.#socket = socket;

		socket.onmessage = (event) => {
			this.#heard(parsed(event.data));
		};

		socket.onclose = ({ code }) => {
			if (this.#socket !== socket) {
				return;
			}

			this.#socket = undefined;

			if (code === CLOSE_NOT_INSTALLED) {
				this.#tell("missing");
			} else {
				this.#again();
			}
		};
	}

	#again(): void {
		if (!this.#stopped) {
			this.#timer = setTimeout(() => void this.#connect(), AGAIN_MS);
		}
	}

	#tell(state: LiveState): void {
		if (state !== "on") {
			this.#show(undefined);
		}

		this.#onState(state);
	}

	#show(frame: string | undefined): void {
		this.#frame = frame;
		this.#onFrame?.();
	}

	#heard(message: Record<string, unknown> | undefined): void {
		switch (message?.["type"]) {
			case "frame":
				this.#device = sizeOf(message["metadata"]) ?? this.#device;
				this.#send({ type: "ack", seq: message["seq"] });
				this.#show(`data:image/jpeg;base64,${String(message["data"])}`);
				break;
			case "status":
				this.#tell(message["connected"] === true ? "on" : "off");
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

/**
 * Whether the browser that shows the pane makes text of this key itself (a paste, an input method, a phone's
 * keyboard), which then arrives as input, not as a key.
 */
export function arrivesAsText(event: KeyLike): boolean {
	const pastes = event.key.toLowerCase() === "v" && !event.altKey && (event.metaKey || event.ctrlKey);

	return pastes || event.keyCode === COMPOSING_KEY_CODE || event.key === "Unidentified";
}

/** The text a key types: a character, Enter's carriage return; none for the others. */
function textOf(key: string): { text?: string } {
	if (key === "Enter") {
		return { text: "\r" };
	}

	return key.length === 1 ? { text: key } : {};
}
