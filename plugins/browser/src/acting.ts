// What a person does with a session's browser itself: its address, its history, its tabs and its window's size.
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Static } from "@earendil-works/pi-roam/v1";
import type { Act } from "../contract.ts";
import { asText, type Launch, launchArgs, startBrowser } from "./agent-browser.ts";
import { browserState, changeBrowser } from "./browsers.ts";
import { isRunning, localBrowser } from "./local-browser.ts";
import { type SizeName, sizeArgs } from "./sizes.ts";
import type { Cookie } from "./their-browser.ts";

const HAS_SCHEME = /^([a-z][a-z\d+.-]*:\/\/|about:|data:)/i;
const LOCAL_HOST = /^(localhost|127\.\d+\.\d+\.\d+|\[::1\]|[^/?#]+\.localhost)(?=[:/?#]|$)/i;
const TAB_ID = /^t\d+$/;
// agent-browser closes no window by itself unless told when. Longer than for the others: it counts only its own commands,
// not what the person does in the window.
const WINDOW_IDLE = "8h";

/** Does `act` in browser `browser`, starting it as `launch` tells to open a page. */
export async function actIn(browser: string, act: Static<typeof Act>, launch: Launch): Promise<void> {
	switch (act.action) {
		case "open":
			await startBrowser(async (args) => localBrowser(browser, args), browserState(browser).size, launch);
			await localBrowser(browser, ["open", "--", addressOf(act.url ?? "")]);
			break;
		case "back":
		case "forward":
		case "reload":
			await localBrowser(browser, [act.action]);
			break;
		case "newTab":
			await localBrowser(browser, ["tab", "new"]);
			break;
		case "switchTab":
			await localBrowser(browser, ["tab", tabOf(act.tab)]);
			break;
		case "closeTab":
			// The browser keeps its last tab, so closing that one closes the browser, and no one drives it then.
			if (browserState(browser).tabs.length > 1) {
				await localBrowser(browser, ["tab", "close", tabOf(act.tab)]);
			} else {
				await localBrowser(browser, ["close"]);
				changeBrowser(browser, { driver: null, window: false });
			}

			break;
		case "window":
			await toWindow(browser, launch);
			break;
	}
}

/**
 * Starts browser `browser` again as a window, at its page and with its cookies and storage: agent-browser can't show a
 * running browser. Its other tabs are left behind. The window stays until the browser closes, or 8 hours without use.
 */
async function toWindow(browser: string, launch: Launch): Promise<void> {
	const run = async (args: readonly string[]) => localBrowser(browser, args);
	const running = await isRunning(browser);
	const url = running ? asText((await run(["get", "url"]))["url"]) : "";
	// Only this process's user may read it: it holds the sign-ins.
	const folder = running ? await mkdtemp(join(tmpdir(), "pi-browser-")) : undefined;
	const state = folder === undefined ? undefined : join(folder, "state.json");

	try {
		if (state !== undefined) {
			await run(["state", "save", state]);
			await run(["close"]);
		}

		await run([
			...launchArgs(launch),
			"--headed",
			"--idle-timeout",
			WINDOW_IDLE,
			...sizeArgs(browserState(browser).size),
		]);

		changeBrowser(browser, { app: launch.app, window: true });

		if (state !== undefined) {
			await run(["state", "load", state]);
		}

		if (url !== "" && url !== "about:blank") {
			await run(["open", "--", url]);
		}
	} finally {
		if (folder !== undefined) {
			await rm(folder, { recursive: true, force: true });
		}
	}
}

/** The app browser `browser` runs, or starts in: `chosen`, unless it still runs in the one chosen before. */
export async function appOf(browser: string, chosen: string | null): Promise<string | null> {
	const { app } = browserState(browser);

	if (app === chosen) {
		return chosen;
	}

	if (await isRunning(browser).catch(() => false)) {
		return app ?? null;
	}

	changeBrowser(browser, { app: chosen });

	return chosen;
}

/** Adds `cookies` to browser `browser`, starting it as `launch` tells when none runs; how many. */
export async function addCookies(browser: string, cookies: readonly Cookie[], launch: Launch): Promise<number> {
	await startBrowser(async (args) => localBrowser(browser, args), browserState(browser).size, launch);
	// Only this process's user may read it: it holds the sign-ins.
	const folder = await mkdtemp(join(tmpdir(), "pi-browser-"));

	try {
		const state = join(folder, "state.json");
		await writeFile(state, JSON.stringify({ cookies, origins: [] }), { mode: 0o600 });
		await localBrowser(browser, ["state", "load", state]);
	} finally {
		await rm(folder, { recursive: true, force: true });
	}

	return cookies.length;
}

/** Gives browser `browser`'s window the size `size`: at once when the browser runs, else when it starts. */
export async function resize(browser: string, size: SizeName): Promise<void> {
	if (await isRunning(browser)) {
		await localBrowser(browser, sizeArgs(size));
	}

	changeBrowser(browser, { size });
}

/** The address a person typed, whole: this machine's own pages over http, the rest over https. */
function addressOf(typed: string): string {
	const address = typed.trim();

	if (HAS_SCHEME.test(address)) {
		return address;
	}

	return `${LOCAL_HOST.test(address) ? "http" : "https"}://${address}`;
}

function tabOf(tab: string | undefined): string {
	if (tab === undefined || !TAB_ID.test(tab)) {
		throw new Error("browser: no such tab");
	}

	return tab;
}
