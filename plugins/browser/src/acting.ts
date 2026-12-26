// What a person does with a session's browser itself: its address, its history, its tabs and its window's size.
import type { Static } from "@earendil-works/pi-roam/v1";
import type { Act } from "../contract.ts";
import { type SignIns, startBrowser } from "./agent-browser.ts";
import { browserState, changeBrowser } from "./browsers.ts";
import { isRunning, localBrowser } from "./local-browser.ts";
import { type SizeName, sizeArgs } from "./sizes.ts";

const HAS_SCHEME = /^([a-z][a-z\d+.-]*:\/\/|about:|data:)/i;
const LOCAL_HOST = /^(localhost|127\.\d+\.\d+\.\d+|\[::1\]|[^/?#]+\.localhost)(?=[:/?#]|$)/i;
const TAB_ID = /^t\d+$/;

/** Does `act` in browser `browser`, starting it with the sign-ins `signIns` tells to open a page. */
export async function actIn(browser: string, act: Static<typeof Act>, signIns: SignIns): Promise<void> {
	switch (act.action) {
		case "open":
			await startBrowser(async (args) => localBrowser(browser, args), browserState(browser).size, signIns);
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
				changeBrowser(browser, { driver: null });
			}

			break;
	}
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
