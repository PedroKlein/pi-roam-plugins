// A model whose next answers a test gives while the sessions run, each knowing what the session heard last.
import { once } from "node:events";
import { createServer, type IncomingMessage } from "node:http";
import type { AddressInfo } from "node:net";

/** An answer of `script` or a text, or one made from everything the session holds. */
export type Answer = string | ((held: string) => string);

export interface LiveModel {
	/** The model that gives the answers of `queue`. */
	at(queue: string): { readonly baseUrl: string };
	/** What `queue` says next. */
	next(queue: string, ...answers: readonly Answer[]): void;
	close(): void;
}

export async function liveModel(): Promise<LiveModel> {
	const queues = new Map<string, Answer[]>();

	const server = createServer((request, response) => {
		void bodyOf(request).then((held) => {
			const answers = queues.get(request.url?.split("/")[1] ?? "");
			// Pi Roam also has the model name sessions, without tools.
			const answer = held.includes('"tools"') ? (answers?.shift() ?? "Nothing more.") : "A name";
			response.writeHead(200, { "content-type": "text/event-stream" });
			response.end(streamed(typeof answer === "string" ? answer : answer(held)));
		});
	});

	server.listen(0, "127.0.0.1");
	await once(server, "listening");
	const { port } = server.address() as AddressInfo;

	return {
		at: (queue) => ({ baseUrl: `http://127.0.0.1:${String(port)}/${queue}` }),
		next: (queue, ...answers) => {
			queues.set(queue, [...(queues.get(queue) ?? []), ...answers]);
		},
		close: () => {
			server.closeAllConnections();
			server.close();
		},
	};
}

async function bodyOf(request: IncomingMessage): Promise<string> {
	const parts: Buffer[] = [];

	for await (const part of request) {
		parts.push(part as Buffer);
	}

	return Buffer.concat(parts).toString();
}

function streamed(answer: string): string {
	const args = /codemode (\{[\s\S]*)$/.exec(answer)?.[1];

	const call = {
		index: 0,
		id: crypto.randomUUID(),
		type: "function",
		function: { name: "codemode", arguments: args },
	};

	const delta = args === undefined ? { content: answer } : { tool_calls: [call] };
	const reason = args === undefined ? "stop" : "tool_calls";

	const chunks = [
		{ index: 0, delta: { role: "assistant", ...delta } },
		{ index: 0, delta: {}, finish_reason: reason },
	];

	const lines = chunks.map((choice) => ({ id: "1", object: "chat.completion.chunk", choices: [choice] }));

	return [...lines.map((line) => JSON.stringify(line)), "[DONE]"].map((line) => `data: ${line}\n\n`).join("");
}
