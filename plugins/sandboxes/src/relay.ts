// How the worker of a session reaches its box on a runner: through a socket of this device, with a ticket that stands for
// that one box. The runners' connections are the server's own.
import { randomBytes } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { createServer, type Server, type Socket } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Transport, TransportEvents } from "@earendil-works/pi-roam/v1/server";
import type { Ticket } from "../contract.ts";

const LINE_MAX = 200;

type Open = (token: string, events: TransportEvents) => Promise<Transport>;

export class Relay {
	readonly #opens = new Map<string, Open>();
	readonly #tickets = new Map<string, string>();
	#served: { readonly folder: string; readonly server: Server } | undefined;

	async start(): Promise<void> {
		const folder = await mkdtemp(join(tmpdir(), "pi-sandboxes-"));

		const server = createServer((client) => {
			this.#greet(client);
		});

		await new Promise<void>((resolve, reject) => {
			server.once("error", reject);
			server.listen(join(folder, "relay"), resolve);
		});

		this.#served = { folder, server };
	}

	async end(): Promise<void> {
		this.#opens.clear();
		this.#tickets.clear();
		this.#served?.server.close();
		await rm(this.#served?.folder ?? "", { recursive: true, force: true });
	}

	/** The same one each time for a session, which `open` then serves. */
	ticketFor(session: string, open: Open): Ticket {
		if (this.#served === undefined) {
			throw new Error("Pi is still starting");
		}

		const ticket = this.#tickets.get(session) ?? randomBytes(32).toString("hex");
		this.#tickets.set(session, ticket);
		this.#opens.set(ticket, open);

		return { socket: join(this.#served.folder, "relay"), ticket };
	}

	/** Takes a line with the ticket and `pi-env`'s token, answers `ok` or why not, and then only passes bytes on. */
	#greet(client: Socket): void {
		let head = Buffer.alloc(0);

		client.on("error", () => {
			client.destroy();
		});

		const onHead = (chunk: Buffer): void => {
			head = Buffer.concat([head, chunk]);
			const end = head.indexOf("\n");

			if (end >= 0) {
				client.off("data", onHead);
				client.pause();
				const [ticket = "", token = ""] = head.toString("utf8", 0, end).split(" ");
				void this.#connect(client, ticket, token);
			} else if (head.length > LINE_MAX) {
				client.destroy();
			}
		};

		client.on("data", onHead);
	}

	async #connect(client: Socket, ticket: string, token: string): Promise<void> {
		const open = this.#opens.get(ticket);

		if (open === undefined || !/^[0-9a-f]{1,64}$/u.test(token)) {
			client.end("This session has no way to a sandbox\n");

			return;
		}

		const early: Uint8Array[] = [];

		let pass = (piece: Uint8Array): void => {
			early.push(piece);
		};

		try {
			const transport = await open(token, {
				data: (piece) => {
					pass(piece);
				},
				log: () => undefined,
				end: () => {
					client.end();
				},
			});

			client.on("close", () => void transport.close());

			if (client.destroyed) {
				void transport.close();

				return;
			}

			client.write("ok\n");

			pass = (piece) => {
				client.write(piece);
			};

			early.forEach(pass);

			client.on("data", (piece: Buffer) => {
				transport.write(piece);
			});

			client.resume();
		} catch (error) {
			client.end(`${(error instanceof Error ? error.message : String(error)).replaceAll("\n", " ")}\n`);
		}
	}
}
