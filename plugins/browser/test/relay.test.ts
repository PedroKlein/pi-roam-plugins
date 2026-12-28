// The live view lets go of the browser's stream when its page leaves, however early.
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { it, mock } from "node:test";
import { relay } from "../src/stream.ts";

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
		const page = Object.assign(new EventEmitter(), { send: mock.fn(), close: mock.fn() });
		const relayed = relay(page, "left-early", () => false);
		page.emit("close");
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
