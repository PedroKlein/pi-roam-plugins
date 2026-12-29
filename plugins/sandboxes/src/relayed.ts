// The worker's end of relay.ts.
import { connect } from "node:net";
import type { Transport, TransportEvents } from "@earendil-works/pi-roam/v1/worker";
import type { Ticket } from "../contract.ts";

export async function relayed(
	{ socket, ticket }: Ticket,
	token: string,
	events: TransportEvents,
	signal: AbortSignal,
): Promise<Transport> {
	return new Promise((resolve, reject) => {
		const client = connect(socket);
		let head: Buffer | undefined = Buffer.alloc(0);

		const gone = (why: string): void => {
			reject(new Error(why));
			events.end(why);
		};

		signal.addEventListener("abort", () => client.destroy(), { once: true });
		client.on("connect", () => client.write(`${ticket} ${token}\n`));

		client.on("data", (chunk: Buffer) => {
			if (head === undefined) {
				events.data(chunk);

				return;
			}

			head = Buffer.concat([head, chunk]);
			const end = head.indexOf("\n");

			if (end < 0) {
				return;
			}

			const answer = head.toString("utf8", 0, end);
			const rest = head.subarray(end + 1);

			if (answer !== "ok") {
				reject(new Error(answer));

				return;
			}

			head = undefined;
			client.pause();

			resolve({
				write: (data) => {
					client.write(data);
				},
				close: () => {
					client.end();
				},
			});

			// Nothing may come before whoever waits for the transport has it.
			setImmediate(() => {
				if (rest.length > 0) {
					events.data(rest);
				}

				client.resume();
			});
		});

		client.on("error", (error) => {
			gone(error.message);
		});

		client.on("close", () => {
			gone("the connection to the sandbox closed");
		});
	});
}
