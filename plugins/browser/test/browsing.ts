// A session on a real page whose agent (the test model) runs the given scripts with the browser tools, and a small site
// for it to browse.
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { createServer, type RequestListener } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { BACKGROUND_CONTEXT as context, type SessionId, sessionOf, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import { Project } from "@earendil-works/pi-roam/v1/coding";
import { makeWorkspace, Things } from "@earendil-works/pi-roam/v1/server";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import {
	BROWSER_SKIP,
	callAnswer,
	DESKTOP,
	ids,
	type OpenedPage,
	openPage,
	owner,
	TEST_MODEL_PROVIDER,
	targetPath,
	testModelProvider,
	type Viewport,
} from "@earendil-works/pi-roam/v1/testing";

const ROOT = fileURLToPath(new URL("../", import.meta.url));

/** Whether agent-browser is on this machine. */
export const INSTALLED = installed();

/** Why the page tests can't run here, if they can't. */
export const PAGE_SKIP = BROWSER_SKIP === false && !INSTALLED ? "agent-browser isn't installed" : BROWSER_SKIP;

/** The browser tools, as a script calls them. */
export const TOOLS = "tools.pedroklein__browser__tools";

export interface Browsing extends AsyncDisposable {
	readonly page: OpenedPage;
	readonly browser: OpenedPage["browser"];
	/** The project the session is in. */
	readonly home: WorkspaceId;
	readonly session: SessionId;
	/** The name of the main conversation's browser. */
	readonly name: string;
	/** Runs agent-browser itself in the session's browser. */
	readonly look: (...args: string[]) => Record<string, unknown>;
	/** Sends `text` and waits for the agent's answer `until`. */
	readonly say: (text: string, until: string) => Promise<void>;
	/** Opens the Browser pane from the session's "+" menu. */
	readonly openPane: () => Promise<void>;
	/** Presses the pane's button named `label`. */
	readonly press: (label: string) => Promise<void>;
	/** Opens `url` from the pane's address field. */
	readonly address: (url: string) => Promise<void>;
	/** The names of the tabs in the pane. */
	readonly tabs: () => Promise<string[]>;
	/** The steps listed in the pane. */
	readonly steps: () => Promise<string[]>;
	/** Where `selector` of the agent's page is on the person's screen. */
	readonly spot: (selector: string) => Promise<{ x: number; y: number }>;
}

/** Opens a session whose agent answers each message with the next of `turns`: a script, then its words. */
export async function browsing(
	turns: readonly (readonly [code: string, answer: string])[],
	viewport: Viewport = DESKTOP,
): Promise<Browsing> {
	const folder = await mkdtemp(join(tmpdir(), "browser-page-"));
	const page = await openPage({ plugins: [ROOT, TEST_MODEL_PROVIDER], as: owner, viewport }, context);
	const { browser } = page;
	const by = { kind: "person", person: page.as.person } as const;

	const { pi, home } = await page.server.host.root(async (ctx) => {
		const things = await ctx.get(Things, {});
		const root = await things.pi({}, ctx);
		const input = { folder: ids.folder(folder) };
		const made = await makeWorkspace(things, Project, { workspace: root, name: "Home", input, by }, ctx);

		return { pi: root, home: made.workspace };
	}, context);

	const script = turns.flatMap(([code, answer]) => [callAnswer("codemode", { code }), answer]);
	const provider = await testModelProvider(page.server, { workspace: home, by: page.as, script }, context);
	const model = { provider, model: ids.model("faux-1"), thinking: "off" } as const;

	const made = await page.server.host.root(async (ctx) => {
		const things = await ctx.get(Things, {});

		return makeWorkspace(things, SessionWorkspace, { workspace: home, name: "Browse", input: { model }, by }, ctx);
	}, context);

	const name = `pi-${sessionOf(made.workspace)}`;
	await page.open(targetPath([pi, home, made.workspace], { kind: "workspace", workspace: made.workspace }));

	const look = (...args: string[]) => {
		const printed = execFileSync("agent-browser", ["--session", name, "--json", ...args], { encoding: "utf8" });

		return (JSON.parse(printed) as { data: Record<string, unknown> }).data;
	};

	return {
		page,
		browser,
		home,
		session: sessionOf(made.workspace),
		name,
		look,
		say: async (text, answer) => {
			await browser.wait(`document.querySelector('[contenteditable="true"]')`);
			await browser.type('[contenteditable="true"]', text);
			await browser.click('button[aria-label="Send"]');
			await browser.wait(`document.body.innerText.includes(${JSON.stringify(answer)})`);
		},
		openPane: async () => {
			await browser.wait(`document.querySelector('button[aria-label="Add a view"]')`);
			await browser.click('button[aria-label="Add a view"]');
			const item = `[...document.querySelectorAll("[role=menuitem]")].find((e) => e.textContent.trim() === "Browser")`;
			await browser.wait(item);
			await browser.evaluate(`${item}.click()`);
		},
		press: async (label) => {
			const button = `[...document.querySelectorAll("[data-browser-pane] button, [data-browser-empty] button")].find((b) => (b.getAttribute("aria-label") ?? b.textContent) === ${JSON.stringify(label)} && !b.disabled)`;
			await browser.wait(button);
			await browser.evaluate(`${button}.click()`);
		},
		address: async (url) => {
			const field = `[data-browser-pane] input:not([readonly]), [data-browser-empty] input`;
			await browser.wait(`document.querySelector(${JSON.stringify(field)})`);
			await browser.type(field, url);
			await browser.evaluate(`document.querySelector(${JSON.stringify(field)}).form.requestSubmit()`);
		},
		tabs: async () =>
			browser.evaluate(
				`[...document.querySelectorAll("[data-browser-tab] > button:first-child")].map((b) => b.innerText)`,
			),
		steps: async () =>
			browser.evaluate(
				`[...document.querySelectorAll("[data-browser-steps] li")].map((li) => li.children[1].innerText)`,
			),
		spot: async (selector) => {
			const { x, y, width, height } = look("get", "box", selector) as Record<string, number>;

			return browser.evaluate(`(() => {
				const image = document.querySelector("[data-browser-pane] img");
				const box = image.getBoundingClientRect();
				const scale = box.width / image.naturalWidth;
				return { x: box.x + ${String(Number(x) + Number(width) / 2)} * scale, y: box.y + ${String(Number(y) + Number(height) / 2)} * scale };
			})()`);
		},
		[Symbol.asyncDispose]: async () => {
			await page.close(context);

			if (INSTALLED) {
				spawnSync("agent-browser", ["--session", name, "close"], { stdio: "ignore" });
			}

			await rm(folder, { recursive: true, force: true });
		},
	};
}

export interface Site extends AsyncDisposable {
	readonly url: string;
}

/** Serves `pages`, HTML by path. */
export async function site(pages: Readonly<Record<string, string>>): Promise<Site> {
	return serving((request, response) => {
		const html = pages[request.url ?? ""];
		response.writeHead(html === undefined ? 404 : 200, { "content-type": "text/html; charset=utf-8" });
		response.end(html);
	});
}

/** A site that never answers. */
export async function hangingSite(): Promise<Site> {
	return serving(() => undefined);
}

async function serving(answer: RequestListener): Promise<Site> {
	const server = createServer(answer);

	await new Promise<void>((resolve) => {
		server.listen(0, "127.0.0.1", resolve);
	});

	return {
		url: `http://127.0.0.1:${String((server.address() as AddressInfo).port)}`,
		[Symbol.asyncDispose]: async () =>
			new Promise((resolve) => {
				server.close(() => {
					resolve();
				});

				server.closeAllConnections();
			}),
	};
}

/** Waits, up to `seconds`, until `holds`. */
export async function until(holds: () => boolean | Promise<boolean>, seconds = 5): Promise<void> {
	for (let tries = 0; tries < seconds * 10; tries += 1) {
		if (await holds()) {
			return;
		}

		await new Promise((resolve) => setTimeout(resolve, 100));
	}

	assert.fail(`never held: ${holds.toString()}`);
}

function installed(): boolean {
	try {
		execFileSync("agent-browser", ["--version"], { stdio: "ignore" });

		return true;
	} catch {
		return false;
	}
}
