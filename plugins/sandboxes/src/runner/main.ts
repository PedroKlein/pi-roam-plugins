// The runner: runs the Docker commands of a Pi on this computer. It only connects out. Pi hands it out as one file, with
// link.ts in it, so it imports nothing but that and Node's own modules.
import { type ChildProcessWithoutNullStreams, spawn } from "node:child_process";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { homedir, hostname } from "node:os";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { decode, encode, Frames, type Hello, Peer, PING, PROTOCOL, REFUSED, type Welcome, type Wire } from "./link.ts";

const RETRY_MS = 2000;
const WELCOME_MS = 15_000;
/** Of output that Pi hasn't taken in. */
const WAITING_MAX = 8 * 1024 * 1024;
/** What `pi-env` has to end by itself. */
const ENDING_MS = 5000;
const STDOUT = Buffer.from([1]);
const STDERR = Buffer.from([2]);

const { values, positionals } = parseArgs({
	allowPositionals: true,
	options: { name: { type: "string" }, code: { type: "string" }, state: { type: "string" } },
});

const [pi = ""] = positionals;

if (!URL.canParse(pi)) {
	process.stderr.write("usage: node runner.mjs <address of Pi> [--code <code>] [--name <name>] [--state <folder>]\n");
	process.exit(2);
}

const socketAddress = new URL("/x/pedroklein.sandboxes/runner", pi.replace(/^http/u, "ws"));
const folder = values.state ?? join(homedir(), ".local/share/pi-sandbox-runner");
const tokenFile = join(folder, `token-${socketAddress.host.replaceAll(":", "-")}`);
await mkdir(folder, { recursive: true, mode: 0o700 });

let token = await readFile(tokenFile, "utf8").catch(() => undefined);
let current: { readonly link: string; readonly peer: Peer } | undefined;
let isTold = false;

const log = (text: string): void => {
	process.stdout.write(`${new Date().toISOString()} ${text}\n`);
};

/** Runs what Pi asks for, for as long as their link lasts. */
function serving(ended: () => void): Peer {
	const running = new Map<number, ChildProcessWithoutNullStreams>();

	const peer: Peer = new Peer(
		{
			docker: async ({ channel, args, isLive }) => {
				const id = Number(channel);
				const child = spawn("docker", args as string[]);
				const frames = isLive === true ? new Frames() : undefined;
				running.set(id, child);

				const say = (from: Uint8Array) => (piece: Uint8Array) => {
					peer.write(id, Buffer.concat([from, piece]));

					if (peer.link.waiting > WAITING_MAX) {
						child.stdout.pause();
					}
				};

				peer.channel(id, {
					data: (piece) => {
						for (const whole of frames?.take(piece) ?? [piece]) {
							child.stdin.write(whole);
						}
					},
					end: () => {
						if (frames === undefined) {
							child.kill();
						} else {
							child.stdin.end();
							setTimeout(() => child.kill(), ENDING_MS).unref();
						}
					},
					cut: () => {
						if (frames !== undefined) {
							child.stdin.write(PING);
						}
					},
				});

				child.stdin.on("error", () => undefined);
				child.stdout.on("data", say(STDOUT));
				child.stderr.on("data", say(STDERR));

				child.on("error", (error) => {
					say(STDERR)(Buffer.from(`docker: ${error.message}`));
				});

				child.on("close", (code) => {
					running.delete(id);
					peer.close(id, String(code ?? "killed"));
				});

				return Promise.resolve();
			},
			/** Answers once Docker took the piece; an empty one is the last. */
			input: async ({ channel }, piece) => {
				const stdin = running.get(Number(channel))?.stdin;

				if (stdin?.writable !== true) {
					return;
				}

				if (piece.length === 0) {
					stdin.end();
				} else {
					await new Promise((resolve) => {
						stdin.write(piece, resolve);
					});
				}
			},
		},
		{
			drained: () => {
				if (peer.link.waiting < WAITING_MAX / 2) {
					for (const { stdout } of running.values()) {
						stdout.resume();
					}
				}
			},
			ended,
		},
	);

	return peer;
}

function start(wire: Wire, welcome: Welcome): void {
	if (welcome.token !== undefined) {
		token = welcome.token;
		void writeFile(tokenFile, token, { mode: 0o600 });
	}

	if (!welcome.isResumed || current === undefined) {
		current?.peer.link.end();

		const peer = serving(() => {
			if (current?.peer === peer) {
				current = undefined;
			}
		});

		current = { link: welcome.link, peer };
	}

	log(welcome.isResumed ? "connected again, going on where it broke" : `connected to ${pi}`);
	current.peer.link.attach(wire, welcome.received);
}

/** Asks with fetch, because a WebSocket never says why it failed. */
async function tellWhy(): Promise<void> {
	const why = await fetch(pi, { signal: AbortSignal.timeout(WELCOME_MS) }).then(
		({ status }) => `it answers ${String(status)}, but takes no runner`,
		(error: unknown) => {
			const { cause, message } = error as Error;

			return cause instanceof Error ? cause.message : message;
		},
	);

	log(`can't connect to ${pi}, trying again: ${why}`);
}

/** One connection to Pi, until it ends; answers why Pi turned this runner away, if it did. */
async function connection(): Promise<string | undefined> {
	const socket = new WebSocket(socketAddress);
	socket.binaryType = "arraybuffer";
	let isWelcome = false;

	return new Promise((resolve) => {
		const send = (data: Uint8Array): void => {
			if (socket.readyState === WebSocket.OPEN) {
				socket.send(data as Uint8Array<ArrayBuffer>);
			}
		};

		const over = (refusal?: string): void => {
			clearTimeout(tooLate);

			if (isWelcome && current?.peer.link.isCut === false) {
				log("the connection broke, trying again");
			}

			current?.peer.link.detach(wire);
			resolve(refusal);
		};

		// Not waiting for the other side's goodbye: it may be gone.
		const wire: Wire = {
			send,
			close: () => {
				socket.close();
				over();
			},
		};

		const tooLate = setTimeout(wire.close, WELCOME_MS);

		socket.onopen = () => {
			const hello: Hello = {
				protocol: PROTOCOL,
				name: values.name ?? hostname(),
				...(values.code === undefined ? {} : { code: values.code }),
				...(token === undefined ? {} : { token }),
				...(current === undefined ? {} : { link: current.link }),
				received: current?.peer.link.received ?? 0,
			};

			send(encode({ ...hello }));
		};

		socket.onclose = ({ code, reason }) => {
			over(code === REFUSED ? reason : undefined);
		};

		socket.onerror = () => {
			if (!isWelcome && !isTold) {
				isTold = true;
				void tellWhy();
			}
		};

		socket.onmessage = ({ data }) => {
			const bytes = new Uint8Array(data as ArrayBuffer);

			if (isWelcome) {
				current?.peer.link.take(wire, bytes);

				return;
			}

			isWelcome = true;
			isTold = false;
			clearTimeout(tooLate);
			start(wire, decode(bytes).header as unknown as Welcome);
		};
	});
}

for (;;) {
	const refusal = await connection();

	if (refusal !== undefined) {
		log(`Pi refused this runner: ${refusal}`);
		process.exit(1);
	}

	await new Promise((resolve) => {
		setTimeout(resolve, RETRY_MS);
	});
}
