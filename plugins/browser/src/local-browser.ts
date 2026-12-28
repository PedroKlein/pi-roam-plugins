// agent-browser as the server runs it for the people at a session's pane: on This device, through their login shell
// (their PATH).
import { execFile } from "node:child_process";
import { type Answer, answerOf, closedIfHung, dialogArgs } from "./agent-browser.ts";
import { type BrowserState, browserState, changeBrowser } from "./browsers.ts";

const NOT_FOUND = 127;
// Longer than agent-browser's own 30 seconds, so a browser that hung is told by its answer and closed.
const TIMEOUT_MS = 45_000;

/** agent-browser isn't on the device. */
export class NotInstalled extends Error {}

/** Runs `agent-browser <args>` in browser `browser`; its answer's data. */
export async function localBrowser(browser: string, args: readonly string[]): Promise<Answer> {
	return closedIfHung(async (command) => runOnce(browser, command), args);
}

async function runOnce(browser: string, args: readonly string[]): Promise<Answer> {
	const { promise, resolve, reject } = Promise.withResolvers<Answer>();

	execFile(
		process.env["SHELL"] ?? "/bin/zsh",
		["-lc", 'exec agent-browser "$@"', "agent-browser", "--session", browser, "--json", ...args],
		{ timeout: TIMEOUT_MS },
		(error, stdout, stderr) => {
			if (error?.code === NOT_FOUND) {
				reject(new NotInstalled("agent-browser isn't installed"));

				return;
			}

			try {
				resolve(answerOf(stdout, stderr, error?.code));
			} catch (refused) {
				reject(refused);
			}
		},
	);

	return promise;
}

/** Whether browser `browser` runs; asking starts none, unlike most of agent-browser's commands. */
export async function isRunning(browser: string): Promise<boolean> {
	return (await localBrowser(browser, ["stream", "status"]))["connected"] === true;
}

/** Reads the active tab's title again: the stream's tabs keep the one from before the page loaded. */
export async function readTitle(browser: string): Promise<void> {
	const { title } = await localBrowser(browser, ["get", "title"]);

	if (typeof title === "string" && title !== "") {
		const { tabs } = browserState(browser);
		changeBrowser(browser, { tabs: tabs.map((tab) => (tab.active ? { ...tab, title } : tab)) });
	}
}

/** Reads again whether browser `browser`'s page waits on a dialog. */
export async function readDialog(browser: string): Promise<void> {
	changeBrowser(browser, { dialog: dialogOf(await localBrowser(browser, ["dialog", "status"])) });
}

/** Answers the dialog browser `browser`'s page waits on. */
export async function answerDialog(browser: string, accept: boolean, text: string | undefined): Promise<void> {
	await localBrowser(browser, dialogArgs(accept, text));
	await readDialog(browser);
}

function dialogOf(answer: Answer): BrowserState["dialog"] {
	return answer["hasDialog"] === true
		? {
				kind: String(answer["type"]),
				message: String(answer["message"]),
				value: typeof answer["defaultPrompt"] === "string" ? answer["defaultPrompt"] : "",
			}
		: null;
}
