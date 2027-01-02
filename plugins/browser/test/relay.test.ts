// The live view's end on the server: it lets go of the browser's stream when its page leaves, however early, and sends
// no more pictures than the page takes.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { EventEmitter } from "node:events";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { it } from "node:test";
import { type PageSocket, relay } from "../src/stream.ts";
import { INSTALLED, until } from "./browsing.ts";

it("opens no stream for a page that left while its port was looked up", async () => {
	const folder = await mkdtemp(join(tmpdir(), "browser-relay-"));
	const shell = process.env["SHELL"];
	let connections = 0;

	const server = createServer().on("connection", () => {
		connections += 1;
	});

	await new Promise<void>((resolve) => {
		server.listen(0, "127.0.0.1", resolve);
	});

	const { port } = server.address() as AddressInfo;
	const answer = JSON.stringify({ success: true, data: { port } });
	// Stands in for the login shell that runs agent-browser.
	const slow = join(folder, "shell");
	await writeFile(slow, `#!/bin/sh\nsleep 0.2\necho '${answer}'\n`, { mode: 0o755 });
	process.env["SHELL"] = slow;

	try {
		const page = pageSocket(() => undefined);
		const relayed = relay(page, "left-early", () => false);
		page.close();
		await relayed;
		await new Promise((resolve) => setTimeout(resolve, 200));
		assert.equal(connections, 0);
	} finally {
		if (shell === undefined) {
			delete process.env["SHELL"];
		} else {
			process.env["SHELL"] = shell;
		}

		server.closeAllConnections();
		server.close();
		await rm(folder, { recursive: true });
	}
});

it(
	"sends the next picture once the page has the last one, and 15 a second at most",
	{ skip: INSTALLED ? false : "agent-browser isn't installed" },
	async () => {
		const browser = `relay-${String(process.pid)}`;
		const moves = "data:text/html,<p></p><script>setInterval(() => { document.body.append('a') }, 10)</script>";
		execFileSync("agent-browser", ["--session", browser, "open", moves]);
		let pictures = 0;
		let last = "{}";

		const page = pageSocket((text) => {
			if (text.includes(`"type":"frame"`)) {
				pictures += 1;
				last = text;
			}
		});

		const answer = () => {
			const { seq } = JSON.parse(last) as { seq?: number };
			page.emit("message", Buffer.from(JSON.stringify({ type: "ack", seq })));
		};

		try {
			await relay(page, browser, () => false);
			await until(() => pictures > 0);
			await new Promise((resolve) => setTimeout(resolve, 500));
			const unanswered = pictures;
			assert.equal(unanswered, 1);

			for (const end = Date.now() + 2000; Date.now() < end; ) {
				answer();
				await new Promise((resolve) => setTimeout(resolve, 5));
			}

			assert.ok(pictures > 5 && pictures <= 35, `${String(pictures)} pictures in two seconds`);
		} finally {
			page.close();
			execFileSync("agent-browser", ["--session", browser, "close"]);
		}
	},
);

/** A page's view socket, which hands `hears` what it is sent. */
function pageSocket(hears: (text: string) => void): EventEmitter & PageSocket {
	const page = Object.assign(new EventEmitter(), {
		OPEN: 1,
		readyState: 1,
		send: hears,
		close: () => {
			page.readyState = 3;
			page.emit("close");
		},
	});

	return page;
}
