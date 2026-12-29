// Pi's side of the connections that runners open to it.
import { randomUUID } from "node:crypto";
import { createReadStream, createWriteStream } from "node:fs";
import { finished } from "node:stream/promises";
import type { Transport, TransportEvents } from "@earendil-works/pi-roam/v1/server";
import { type Engine, HERE } from "./engine.ts";
import { type RunOptions, SAID_MAX, told } from "./program.ts";
import {
	decode,
	encode,
	Frames,
	type Hello,
	Peer,
	PING,
	PROTOCOL,
	REFUSED,
	type Welcome,
	type Wire,
} from "./runner/link.ts";

const HELLO_MS = 10_000;
/** Sessions go on by themselves as Pi starts, before the runners found it again. */
const RETURN_MS = 60_000;
const PIECE = 1024 * 1024;
const STDOUT = 1;
const LATE = "too late";

/** What is used of the WebSocket that Roam hands over. */
export interface RunnerSocket {
	send(data: Uint8Array): void;
	close(code?: number, reason?: string): void;
	terminate(): void;
	on(event: "message", heard: (data: Buffer) => void): unknown;
	once(event: "close", heard: () => void): unknown;
}

interface Doors {
	/** A new token for a runner whose code is good. */
	readonly join: (name: string, code: string) => Promise<string | undefined>;
	readonly knows: (name: string, token: string) => Promise<boolean>;
	/** The runner's connection came or went. */
	readonly changed: (name: string, isConnected: boolean) => void;
}

interface Held {
	readonly link: string;
	readonly peer: Peer;
}

export class RunnerHub {
	readonly #links = new Map<string, Held>();
	readonly #arrivals: (() => void)[] = [];
	/** The ones that came since Pi started. */
	readonly #seen = new Set<string>();
	readonly #startedAt = Date.now();
	#doors: Doors | undefined;

	/** Lets runners in from now on; before, they are told to come again. */
	start(doors: Doors): void {
		this.#doors = doors;
	}

	/** Pi stops: every call to a runner fails now, so none holds the stop up. */
	close(): void {
		this.#doors = undefined;

		for (const name of [...this.#links.keys()]) {
			this.drop(name);
		}

		this.#arrived();
	}

	drop(name: string): void {
		this.#links.get(name)?.peer.link.end();
	}

	/** Serves one connection of a runner until it breaks. */
	async accept(socket: RunnerSocket): Promise<void> {
		const doors = this.#doors;

		if (doors === undefined) {
			socket.close();

			return;
		}

		// Nothing may arrive unheard while the runner is checked.
		const early: Uint8Array[] = [];

		let take = (data: Uint8Array): void => {
			early.push(data);
		};

		const first = Promise.withResolvers<undefined>();

		const closed = new Promise<void>((resolve) => {
			socket.once("close", () => {
				resolve();
			});
		});

		socket.on("message", (data: Buffer) => {
			take(data);
			first.resolve(undefined);
		});

		const tooLate = setTimeout(() => {
			socket.terminate();
		}, HELLO_MS);

		await Promise.race([first.promise, closed]);
		clearTimeout(tooLate);
		const [opening] = early.splice(0, 1);

		if (opening === undefined) {
			return;
		}

		const hello = helloOf(opening);

		if (hello === undefined) {
			socket.close(REFUSED, "give it a --name of letters, digits, dots and dashes");

			return;
		}

		const admitted = await admit(hello, doors, this.isConnected(hello.name));

		if (typeof admitted === "string") {
			socket.close(REFUSED, admitted);

			return;
		}

		const { name } = hello;
		const known = this.#links.get(name);
		const isResumed = known !== undefined && known.link === hello.link;
		const { link, peer } = isResumed ? known : this.#fresh(name);

		const wire: Wire = {
			send: (bytes) => {
				socket.send(bytes);
			},
			close: () => {
				socket.terminate();
			},
		};

		const welcome: Welcome = { link, isResumed, received: peer.link.received, ...admitted };
		socket.send(encode({ ...welcome }));
		peer.link.attach(wire, isResumed ? hello.received : 0);

		take = (bytes) => {
			peer.link.take(wire, bytes);
		};

		early.forEach(take);
		doors.changed(name, true);
		await closed;
		peer.link.detach(wire);

		if (peer.link.isCut) {
			this.#doors?.changed(name, false);
		}
	}

	/** Resolves once it is connected, or Pi stops. */
	async back(runner: string): Promise<void> {
		while (this.#doors !== undefined && !this.#links.has(runner)) {
			await this.#arrival();
		}
	}

	/** Whether it answers now, not only soon again. */
	isConnected(runner: string): boolean {
		return this.#links.get(runner)?.peer.link.isCut === false;
	}

	/** `pi-env`'s bytes, which `docker` with `args` runs there. */
	async open(runner: string, args: readonly string[], token: string, events: TransportEvents): Promise<Transport> {
		return openOn(await this.#peerOf(runner), [...args, "serve", "--token", token], token, events);
	}

	/** The one a sandbox's settings name. */
	engineOf(runner: string): Engine {
		return runner === "" ? HERE : this.engine(runner);
	}

	engine(runner: string): Engine {
		return {
			runner,
			run: async (args, options) => runOn(await this.#peerOf(runner), args, options),
			reaching: (args) => ({
				transport: async (token, events) => this.open(runner, await args(), token, events),
			}),
		};
	}

	async #peerOf(runner: string): Promise<Peer> {
		for (;;) {
			const held = this.#links.get(runner);

			if (held !== undefined) {
				return held.peer;
			}

			const left = this.#seen.has(runner) ? 0 : this.#startedAt + RETURN_MS - Date.now();

			if (left <= 0 || this.#doors === undefined) {
				throw new Error(`${runner} isn't connected, so this session's sandbox can't be reached`);
			}

			let timer: NodeJS.Timeout | undefined;

			const tooLate = new Promise<void>((resolve) => {
				timer = setTimeout(resolve, left);
			});

			await Promise.race([this.#arrival(), tooLate]);
			clearTimeout(timer);
		}
	}

	async #arrival(): Promise<void> {
		return new Promise((resolve) => {
			this.#arrivals.push(resolve);
		});
	}

	#fresh(name: string): Held {
		this.drop(name);

		const peer = new Peer(
			{},
			{
				ended: () => {
					if (this.#links.get(name)?.peer === peer) {
						this.#links.delete(name);
						this.#doors?.changed(name, false);
					}
				},
			},
		);

		const held = { link: randomUUID(), peer };
		this.#links.set(name, held);
		this.#seen.add(name);
		this.#arrived();

		return held;
	}

	#arrived(): void {
		for (const arrived of this.#arrivals.splice(0)) {
			arrived();
		}
	}
}

function helloOf(data: Uint8Array): Hello | undefined {
	try {
		const { name, protocol, code, token, link, received } = decode(data).header;
		const text = (key: string, value: unknown) => (typeof value === "string" ? { [key]: value } : {});

		return typeof name === "string" && /^[A-Za-z0-9][A-Za-z0-9._-]{0,59}$/u.test(name)
			? {
					name,
					protocol: Number(protocol),
					received: Number(received),
					...text("code", code),
					...text("token", token),
					...text("link", link),
				}
			: undefined;
	} catch {
		return undefined;
	}
}

/** Why it may not come in, or a token if it came with a good code. */
async function admit(hello: Hello, doors: Doors, isTaken: boolean): Promise<{ readonly token?: string } | string> {
	const { protocol, name, code, token } = hello;

	if (protocol !== PROTOCOL) {
		return "it is of another version than Pi. Download it again";
	}

	if (token !== undefined && (await doors.knows(name, token))) {
		return {};
	}

	if (isTaken) {
		return `another computer is connected as ${name}. Give this one a --name`;
	}

	const issued = code === undefined ? undefined : await doors.join(name, code);

	return issued === undefined
		? "its code is wrong, used or too old. The Runners page gives a new one"
		: { token: issued };
}

async function runOn(
	peer: Peer,
	args: readonly string[],
	{ input = "", output, seconds = 120 }: RunOptions = {},
): Promise<string> {
	const channel = peer.nextChannel();
	const to = output === undefined ? undefined : createWriteStream(output.file);
	const said: Record<"out" | "error", string> = { out: "", error: "" };
	const decoders = { out: new TextDecoder(), error: new TextDecoder() };
	const ended = Promise.withResolvers<string>();

	peer.channel(channel, {
		data: (piece) => {
			const from = piece[0] === STDOUT ? "out" : "error";
			const bytes = piece.subarray(1);

			if (from === "out" && to !== undefined) {
				to.write(bytes);
			} else {
				said[from] = (said[from] + decoders[from].decode(bytes, { stream: true })).slice(-SAID_MAX);
			}
		},
		end: ended.resolve,
		cut: () => undefined,
	});

	const tooLate = setTimeout(() => {
		peer.close(channel, LATE);
		ended.resolve(LATE);
	}, seconds * 1000);

	try {
		await peer.call("docker", { channel, args, isLive: false });
		// A program can end before it read everything: then its own failure says why.
		await Promise.race([feed(peer, channel, input), ended.promise]);
		const code = await ended.promise;

		if (to !== undefined) {
			to.end();
			await finished(to);
		}

		if (code === LATE) {
			throw new Error(`It took over ${String(seconds)} seconds`);
		}

		if (code !== "0") {
			throw new Error(told(`${said.out}\n${said.error}\n${/^\d+$/u.test(code) ? "" : code}`));
		}

		return said.out.trim();
	} finally {
		clearTimeout(tooLate);
		to?.destroy();
	}
}

async function feed(peer: Peer, channel: number, input: string | { readonly file: string }): Promise<void> {
	const pieces =
		typeof input === "string" ? [Buffer.from(input)] : createReadStream(input.file, { highWaterMark: PIECE });

	for await (const piece of pieces) {
		if ((piece as Buffer).length > 0) {
			await peer.call("input", { channel }, piece as Buffer);
		}
	}

	await peer.call("input", { channel });
}

/** `pi-env`'s bytes, with a ping of its own to both sides while the connection is broken. */
async function openOn(peer: Peer, args: readonly string[], token: string, events: TransportEvents): Promise<Transport> {
	const channel = peer.nextChannel();
	const frames = new Frames(`PI-ENV ${token}\n`);

	peer.channel(channel, {
		data: (piece) => {
			if (piece[0] === STDOUT) {
				for (const whole of frames.take(piece.subarray(1))) {
					events.data(whole);
				}
			} else {
				events.log(Buffer.from(piece.subarray(1)).toString("utf8"));
			}
		},
		end: (reason) => {
			events.end(`the sandbox's program ended: ${reason}`);
		},
		cut: () => {
			if (frames.hasStarted) {
				events.data(PING);
			}
		},
	});

	await peer.call("docker", { channel, args, isLive: true });

	return {
		write: (data) => {
			peer.write(channel, data);
		},
		close: () => {
			peer.close(channel, "closed");
		},
	};
}
