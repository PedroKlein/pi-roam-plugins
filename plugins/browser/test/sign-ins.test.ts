// Copying a person's sign-ins from the browser they use: the agent asks, a person allows it on the card, and only then
// the cookies of those sites reach the agent's browser.
import assert from "node:assert/strict";
import { type ChildProcess, execFile, spawn } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { it } from "node:test";
import { promisify } from "node:util";
import { SHOTS } from "@earendil-works/pi-roam/v1/testing";
import { browsing, PAGE_SKIP, TOOLS, until } from "./browsing.ts";

const ab = async (...args: string[]) => promisify(execFile)("agent-browser", args, { encoding: "utf8" });

// The person's own browser here: a Chromium with remote debugging on this port, which the server reads at start.
const THEIR_PORT = 9341;
process.env["PI_BROWSER_DEBUG_PORT"] = String(THEIR_PORT);
const CHROMIUM = process.env["CHROMIUM_BIN"];
const SKIP = CHROMIUM === undefined ? "CHROMIUM_BIN isn't set" : PAGE_SKIP;

for (const [answer, who] of [
	["Yes", "Ann"],
	["No", "Nobody"],
] as const) {
	it(
		`copies the sign-ins of the sites a person allows, and none before or after a no (${answer})`,
		{ skip: SKIP },
		async () => {
			assert.ok(CHROMIUM !== undefined);
			await using signedIn = await signInSite();
			await using _theirs = await theirBrowser(CHROMIUM, `${signedIn.url}login`);
			await using at = await browsing([
				[
					`await ${TOOLS}.open({ url: "data:text/html,<title>Start</title>" }); return await ${TOOLS}.signins({ sites: ["127.0.0.1"] })`,
					"I asked for your sign-ins.",
				],
				[`return 1`, "Going on with the account."],
			]);
			const { browser, say } = at;

			// Not `look`: it would block the site, which runs in this process.
			const whoIs = async () => {
				const run = async (...args: string[]) =>
					(
						JSON.parse((await ab("--session", at.name, "--json", ...args)).stdout) as {
							data: Record<string, unknown>;
						}
					).data;

				await run("open", signedIn.url);

				return (await run("get", "title"))["title"];
			};

			await say("Check my account.", "I asked for your sign-ins.");
			await browser.wait(`document.body.innerText.includes("Copy your sign-ins for 127.0.0.1")`);
			assert.equal(await whoIs(), "Nobody");
			await browser.screenshot(join(SHOTS, "browser-sign-ins.png"));

			const button = `[...document.querySelectorAll("button")].find((b) => b.textContent.trim() === ${JSON.stringify(answer)})`;
			await browser.wait(button);
			await browser.evaluate(`${button}.click()`);

			await browser.wait(`document.body.innerText.includes("Going on with the account.")`);
			assert.equal(await whoIs(), who);
			assert.deepEqual(browser.errors, []);
			assert.deepEqual(at.page.server.errors, []);
		},
	);
}

/** A site whose `/login` signs in with a cookie pages can't read, and whose `/` is titled with who is signed in. */
async function signInSite(): Promise<{ url: string } & AsyncDisposable> {
	const server = createServer((request, response) => {
		if (request.url === "/login") {
			response.writeHead(200, { "content-type": "text/html", "set-cookie": "who=ann; Path=/; HttpOnly" });
			response.end("<title>Signed in</title>");

			return;
		}

		const ann = (request.headers.cookie ?? "").includes("who=ann");
		response.writeHead(200, { "content-type": "text/html" });
		response.end(`<title>${ann ? "Ann" : "Nobody"}</title>`);
	});

	await new Promise<void>((resolve) => {
		server.listen(0, "127.0.0.1", resolve);
	});

	return {
		url: `http://127.0.0.1:${String((server.address() as AddressInfo).port)}/`,
		[Symbol.asyncDispose]: async () => {
			server.closeAllConnections();
			await new Promise((resolve) => server.close(resolve));
		},
	};
}

/** The person's browser, signed in at `page`, with remote debugging on `THEIR_PORT`. */
async function theirBrowser(binary: string, page: string): Promise<AsyncDisposable> {
	const folder = await mkdtemp(join(tmpdir(), "their-browser-"));

	const process: ChildProcess = spawn(
		binary,
		[`--remote-debugging-port=${String(THEIR_PORT)}`, `--user-data-dir=${folder}`, page],
		{ stdio: "ignore" },
	);

	await until(async () =>
		fetch(`http://127.0.0.1:${String(THEIR_PORT)}/json/version`).then(
			(response) => response.ok,
			() => false,
		),
	);

	return {
		[Symbol.asyncDispose]: async () => {
			const exited = new Promise((resolve) => process.once("exit", resolve));
			process.kill();
			await exited;
			await rm(folder, { recursive: true, force: true, maxRetries: 3 });
		},
	};
}
