// agent-browser as the server runs it for the people at a session's pane: on This device, through their login shell
// (their PATH).
import { execFile } from "node:child_process";
import { type Answer, answerOf, browserSession, dialogArgs } from "./agent-browser.ts";
import { type BrowserState, browserState, changeBrowser } from "./browsers.ts";

const NOT_FOUND = 127;

/** agent-browser isn't on the device. */
export class NotInstalled extends Error {}

/** Runs `agent-browser <args>` in session `session`'s browser; its answer's data. */
export async function localBrowser(session: string, args: readonly string[]): Promise<Answer> {
	const { promise, resolve, reject } = Promise.withResolvers<Answer>();

	execFile(
		process.env["SHELL"] ?? "/bin/zsh",
		["-lc", 'exec agent-browser "$@"', "agent-browser", "--session", browserSession(session), "--json", ...args],
		{ timeout: 30_000 },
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

/** Whether session `session`'s browser runs; asking starts none, unlike most of agent-browser's commands. */
export async function isRunning(session: string): Promise<boolean> {
	return (await localBrowser(session, ["stream", "status"]))["connected"] === true;
}

/** Reads the active tab's title again: the stream's tabs keep the one from before the page loaded. */
export async function readTitle(session: string): Promise<void> {
	const { title } = await localBrowser(session, ["get", "title"]);

	if (typeof title === "string" && title !== "") {
		const { tabs } = browserState(session);
		changeBrowser(session, { tabs: tabs.map((tab) => (tab.active ? { ...tab, title } : tab)) });
	}
}

/** Reads again whether session `session`'s page waits on a dialog. */
export async function readDialog(session: string): Promise<void> {
	changeBrowser(session, { dialog: dialogOf(await localBrowser(session, ["dialog", "status"])) });
}

/** Answers the dialog session `session`'s page waits on. */
export async function answerDialog(session: string, accept: boolean, text: string | undefined): Promise<void> {
	await localBrowser(session, dialogArgs(accept, text));
	await readDialog(session);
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
