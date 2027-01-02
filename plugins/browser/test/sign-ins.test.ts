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
import {
	type Ctx,
	BACKGROUND_CONTEXT as context,
	editor,
	type PiRoamPrincipal,
	Request,
	RequestInbox,
} from "@earendil-works/pi-roam/v1";
import { person, SHOTS } from "@earendil-works/pi-roam/v1/testing";
import { browsing, PAGE_SKIP, TOOLS, until } from "./browsing.ts";

const ab = async (...args: string[]) => promisify(execFile)("agent-browser", args, { encoding: "utf8" });

// The person's own browser here: a Chromium with remote debugging on this port, which the server reads at start.
const THEIR_PORT = 9341;
process.env["PI_BROWSER_DEBUG_PORT"] = String(THEIR_PORT);
const CHROMIUM = process.env["CHROMIUM_BIN"];
const SKIP = CHROMIUM === undefined ? "CHROMIUM_BIN isn't set" : PAGE_SKIP;

it("copies the sign-ins of the sites a person allows, and none before or after a no", { skip: SKIP }, async () => {
	assert.ok(CHROMIUM !== undefined);
	await using signedIn = await signInSite();
	const elsewhere = signedIn.url.replace("127.0.0.1", "localhost");
	await using _theirs = await theirBrowser(CHROMIUM, `${signedIn.url}app/login`, `${elsewhere}app/login`);
	const asks = `return await ${TOOLS}.signins({ sites: ["127.0.0.1"] })`;
	await using at = await browsing([
		[`await ${TOOLS}.open({ url: "data:text/html,<title>Start</title>" }); ${asks}`, "I asked for your sign-ins."],
		[`return 1`, "Going on without them."],
		[asks, "I asked again."],
		[`return 1`, "Going on with the account."],
	]);
	const { browser, say } = at;
	const ana = await person(at.page.server, { name: "Ana", in: [at.home], role: editor }, context);

	const as = async <T>(one: typeof ana, fn: (ctx: Ctx<PiRoamPrincipal>) => Promise<T>) =>
		(await at.page.server.client(one, context)).root(fn, context);

	// Not `look`: it would block the site, which runs in this process.
	const whoIs = async (url = signedIn.url) => {
		const run = async (...args: string[]) =>
			(JSON.parse((await ab("--session", at.name, "--json", ...args)).stdout) as { data: Record<string, unknown> })
				.data;

		await run("open", `${url}app/`);

		return (await run("get", "title"))["title"];
	};

	const answer = async (label: string) => {
		const button = `[...document.querySelectorAll("button")].find((b) => b.textContent.trim() === ${JSON.stringify(label)})`;
		await browser.wait(button);
		await browser.evaluate(`${button}.click()`);
	};

	await say("Check my account.", "I asked for your sign-ins.");
	await browser.wait(`document.body.innerText.includes("Copy your sign-ins for 127.0.0.1")`);
	assert.equal(await whoIs(), "Nobody");

	// The browser copied from is the device owner's: another Editor can't answer for them.
	const [request] = await as(at.page.as, async (ctx) => {
		const { rows } = await (await ctx.get(RequestInbox, {})).actionablePage({ limit: 10 }, ctx);

		return rows.map((row) => row.request);
	});

	assert.ok(request);

	await assert.rejects(
		as(ana, async (ctx) => (await ctx.get(Request, { request })).answer?.({ answer: { allow: true } }, ctx)),
		/not given to this caller/,
	);

	await browser.screenshot(join(SHOTS, "browser-sign-ins.png"));
	await answer("No");
	await browser.wait(`document.body.innerText.includes("Going on without them.")`);
	assert.equal(await whoIs(), "Nobody");

	await say("Ask me again.", "I asked again.");
	await answer("Yes");
	await browser.wait(`document.body.innerText.includes("Going on with the account.")`);
	assert.equal(await whoIs(), "Ann");
	assert.equal(await whoIs(elsewhere), "Nobody");
	assert.deepEqual(browser.errors, []);
	assert.deepEqual(at.page.server.errors, []);
});

/** A site whose `/app/login` signs in to `/app` with a cookie pages can't read, and whose pages are titled with who is signed in. */
async function signInSite(): Promise<{ url: string } & AsyncDisposable> {
	const server = createServer((request, response) => {
		if (request.url === "/app/login") {
			response.writeHead(200, { "content-type": "text/html", "set-cookie": "who=ann; Path=/app; HttpOnly" });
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

/** The person's browser, signed in at `first` and `second`, with remote debugging on `THEIR_PORT`. */
async function theirBrowser(binary: string, first: string, second: string): Promise<AsyncDisposable> {
	const folder = await mkdtemp(join(tmpdir(), "their-browser-"));

	const process: ChildProcess = spawn(
		binary,
		[
			`--remote-debugging-port=${String(THEIR_PORT)}`,
			`--user-data-dir=${folder}`,
			// Chromium starts for root, in a container, only without its sandbox.
			"--no-sandbox",
			first,
		],
		{ stdio: "ignore" },
	);

	await until(async () =>
		fetch(`http://127.0.0.1:${String(THEIR_PORT)}/json/version`).then(
			(response) => response.ok,
			() => false,
		),
	);

	await fetch(`http://127.0.0.1:${String(THEIR_PORT)}/json/new?${encodeURIComponent(second)}`, { method: "PUT" });

	return {
		[Symbol.asyncDispose]: async () => {
			const exited = new Promise((resolve) => process.once("exit", resolve));
			process.kill();
			await exited;
			await rm(folder, { recursive: true, force: true, maxRetries: 3 });
		},
	};
}
