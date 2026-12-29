// What Pi and a runner send each other: calls and streams of bytes over a link that outlives its connection. Both sides
// have this file. It imports nothing, so that Pi can hand out the runner as one file.

/** A runner that speaks another protocol is refused. What it does is run `docker`, so this rarely has to change. */
export const PROTOCOL = 1;

export type Json = Readonly<Record<string, unknown>>;

interface Message {
	readonly header: Json;
	readonly payload: Uint8Array;
}

/** What carries a link for a while: one WebSocket. */
export interface Wire {
	readonly send: (data: Uint8Array) => void;
	readonly close: () => void;
}

/** A runner's first message on each connection. */
export interface Hello {
	readonly protocol: number;
	readonly name: string;
	/** The code of the Runners page. Only counts without a good token. */
	readonly code?: string;
	/** What it got for its code. */
	readonly token?: string;
	/** The link it goes on with, and the last message of it that it has. */
	readonly link?: string;
	readonly received: number;
}

export interface Welcome {
	readonly link: string;
	readonly isResumed: boolean;
	readonly received: number;
	readonly token?: string;
}

/** Closes a connection whose runner may not come in; the reason says why. */
export const REFUSED = 4403;

const BEAT_MS = 5000;
const SILENCE_MS = 15_000;
/** How long a link outlives its last connection. */
export const HELD_MS = 5 * 60_000;
const ACK_EVERY = 32;

export function encode(header: Json, payload: Uint8Array = new Uint8Array()): Uint8Array {
	const head = Buffer.from(JSON.stringify(header));
	const length = Buffer.alloc(4);
	length.writeUInt32BE(head.length);

	return Buffer.concat([length, head, payload]);
}

export function decode(data: Uint8Array): Message {
	const all = Buffer.from(data.buffer, data.byteOffset, data.byteLength);
	const end = 4 + all.readUInt32BE(0);

	return { header: JSON.parse(all.toString("utf8", 4, end)) as Json, payload: all.subarray(end) };
}

interface LinkEvents {
	readonly message: (message: Message) => void;
	/** Every few seconds while no wire carries the link. */
	readonly cut: () => void;
	/** The other side took in more of what was sent. */
	readonly drained: () => void;
	/** For good: it was without a wire for too long, or ended. */
	readonly ended: () => void;
}

/**
 * An ordered stream of messages that outlives the connection beneath it. Each side numbers what it sends and keeps it
 * until the other has it, so after a break the new wire goes on where the old one stopped.
 */
class Link {
	readonly #events: LinkEvents;
	readonly #beating: ReturnType<typeof setInterval>;
	#wire: Wire | undefined;
	#heardAt = Date.now();
	#cutAt = Date.now();
	#sent = 0;
	#received = 0;
	#acked = 0;
	#kept: { readonly n: number; readonly data: Uint8Array }[] = [];
	#waiting = 0;

	constructor(events: LinkEvents) {
		this.#events = events;

		this.#beating = setInterval(() => {
			this.#beat();
		}, BEAT_MS);
	}

	/** The number of the last message taken in. */
	get received(): number {
		return this.#received;
	}

	get isCut(): boolean {
		return this.#wire === undefined;
	}

	/** The bytes that the other side may not have yet. */
	get waiting(): number {
		return this.#waiting;
	}

	send(header: Json, payload?: Uint8Array): void {
		this.#sent += 1;
		const data = encode({ ...header, n: this.#sent }, payload);
		this.#kept.push({ n: this.#sent, data });
		this.#waiting += data.length;
		this.#wire?.send(data);
	}

	/** Goes on over `wire`, whose other side has everything up to message `has`. */
	attach(wire: Wire, has: number): void {
		this.#wire?.close();
		this.#wire = wire;
		this.#heardAt = Date.now();
		this.#drop(has);

		for (const { data } of this.#kept) {
			wire.send(data);
		}
	}

	detach(wire: Wire): void {
		if (this.#wire === wire) {
			this.#wire = undefined;
			this.#cutAt = Date.now();
		}
	}

	take(wire: Wire, data: Uint8Array): void {
		if (this.#wire !== wire) {
			return;
		}

		this.#heardAt = Date.now();
		const { header, payload } = decode(data);

		if (typeof header["ack"] === "number") {
			this.#drop(header["ack"]);

			return;
		}

		const n = Number(header["n"]);

		if (n <= this.#received) {
			return;
		}

		if (n !== this.#received + 1) {
			wire.close();

			return;
		}

		this.#received = n;

		if (n - this.#acked >= ACK_EVERY) {
			this.#ack();
		}

		this.#events.message({ header, payload });
	}

	end(): void {
		clearInterval(this.#beating);
		this.#wire?.close();
		this.#wire = undefined;
		this.#kept = [];
		this.#waiting = 0;
		this.#events.ended();
	}

	#ack(): void {
		this.#acked = this.#received;
		this.#wire?.send(encode({ ack: this.#received }));
	}

	#drop(has: number): void {
		const kept = this.#kept.filter(({ n }) => n > has);

		if (kept.length < this.#kept.length) {
			this.#kept = kept;
			this.#waiting = kept.reduce((sum, { data }) => sum + data.length, 0);
			this.#events.drained();
		}
	}

	#beat(): void {
		const wire = this.#wire;

		if (wire !== undefined && Date.now() - this.#heardAt > SILENCE_MS) {
			this.detach(wire);
			wire.close();
		}

		if (this.#wire !== undefined) {
			this.#ack();
		} else if (Date.now() - this.#cutAt > HELD_MS) {
			this.end();
		} else {
			this.#events.cut();
		}
	}
}

/** An empty `ping` of pi-env's protocol. Each side of it wants to hear something at least every 30 seconds. */
export const PING: Uint8Array = Buffer.from([0, 0, 0, 11, 6, 0, 0, 0, 0, 0, 0, 0, 2, 0x7b, 0x7d]);

/** Cuts a stream of pi-env's protocol at its frames, so that a ping can go between any two pieces. */
export class Frames {
	#rest: Buffer = Buffer.alloc(0);
	/** The line that ends whatever comes before the first frame. */
	#marker: Buffer | undefined;

	constructor(marker?: string) {
		this.#marker = marker === undefined ? undefined : Buffer.from(marker);
	}

	get hasStarted(): boolean {
		return this.#marker === undefined;
	}

	take(chunk: Uint8Array): readonly Uint8Array[] {
		this.#rest = Buffer.concat([this.#rest, chunk]);
		const whole: Uint8Array[] = [];

		if (this.#marker !== undefined) {
			const at = this.#rest.indexOf(this.#marker);

			if (at < 0) {
				return [];
			}

			whole.push(this.#cut(at + this.#marker.length));
			this.#marker = undefined;
		}

		while (this.#rest.length >= 4 && this.#rest.length >= 4 + this.#rest.readUInt32BE(0)) {
			whole.push(this.#cut(4 + this.#rest.readUInt32BE(0)));
		}

		return whole;
	}

	#cut(length: number): Uint8Array {
		const piece = this.#rest.subarray(0, length);
		this.#rest = this.#rest.subarray(length);

		return piece;
	}
}

export interface Channel {
	readonly data: (piece: Uint8Array) => void;
	readonly end: (reason: string) => void;
	readonly cut: () => void;
}

interface Pending {
	readonly resolve: (value: unknown) => void;
	readonly reject: (error: Error) => void;
}

export type Handler = (args: Json, payload: Uint8Array) => Promise<unknown>;

const LOST = "the connection to the runner was lost";

/** Calls in both directions, and byte streams that calls opened, over one link. */
export class Peer {
	readonly link: Link;
	readonly #calls = new Map<number, Pending>();
	readonly #channels = new Map<number, Channel>();
	readonly #handlers: Readonly<Record<string, Handler>>;
	#next = 1;
	#hasEnded = false;

	constructor(
		handlers: Readonly<Record<string, Handler>>,
		events: { readonly drained?: () => void; readonly ended: () => void },
	) {
		this.#handlers = handlers;

		this.link = new Link({
			message: (message) => {
				this.#take(message);
			},
			cut: () => {
				for (const channel of this.#channels.values()) {
					channel.cut();
				}
			},
			drained: () => events.drained?.(),
			ended: () => {
				this.#hasEnded = true;

				for (const { reject } of this.#calls.values()) {
					reject(new Error(LOST));
				}

				for (const channel of this.#channels.values()) {
					channel.end(LOST);
				}

				this.#calls.clear();
				this.#channels.clear();
				events.ended();
			},
		});
	}

	async call(method: string, args: Json, payload?: Uint8Array): Promise<unknown> {
		if (this.#hasEnded) {
			throw new Error(LOST);
		}

		const id = this.#next++;

		return new Promise((resolve, reject) => {
			this.#calls.set(id, { resolve, reject });
			this.link.send({ call: id, method, args }, payload);
		});
	}

	nextChannel(): number {
		return this.#next++;
	}

	channel(id: number, channel: Channel): void {
		this.#channels.set(id, channel);
	}

	write(id: number, piece: Uint8Array): void {
		if (this.#channels.has(id)) {
			this.link.send({ data: id }, piece);
		}
	}

	/** Forgets channel `id` and tells the other side. */
	close(id: number, reason: string): void {
		if (this.#channels.delete(id)) {
			this.link.send({ end: id, reason });
		}
	}

	#take({ header, payload }: Message): void {
		if (typeof header["data"] === "number") {
			this.#channels.get(header["data"])?.data(payload);
		} else if (typeof header["end"] === "number") {
			const channel = this.#channels.get(header["end"]);
			this.#channels.delete(header["end"]);
			channel?.end(String(header["reason"]));
		} else if (typeof header["reply"] === "number") {
			const pending = this.#calls.get(header["reply"]);
			this.#calls.delete(header["reply"]);

			if (typeof header["error"] === "string") {
				pending?.reject(new Error(header["error"]));
			} else {
				pending?.resolve(header["value"]);
			}
		} else if (typeof header["call"] === "number") {
			void this.#answer(header["call"], String(header["method"]), header["args"] as Json, payload);
		}
	}

	async #answer(id: number, method: string, args: Json, payload: Uint8Array): Promise<void> {
		try {
			const handler = Object.hasOwn(this.#handlers, method) ? this.#handlers[method] : undefined;

			if (handler === undefined) {
				throw new Error(`no such call: ${method}`);
			}

			this.link.send({ reply: id, value: (await handler(args, payload)) ?? null });
		} catch (error) {
			this.link.send({ reply: id, error: error instanceof Error ? error.message : String(error) });
		}
	}
}
