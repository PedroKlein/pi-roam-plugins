// The agents' tools (`pedroklein__browser__tools__<switch>`), each a thin call of agent-browser in the conversation's own
// browser, where the session works.
import {
	agentTool,
	arr,
	bool,
	type Context,
	described,
	int,
	lit,
	obj,
	oneOf,
	opt,
	PluginError,
	type SessionId,
	SessionRequestReceipt,
	type Static,
	str,
} from "@earendil-works/pi-roam/v1";
import { conversationKey } from "@earendil-works/pi-roam/v1/harness";
import { chord, type ExecutionEnv } from "@earendil-works/pi-roam/v1/worker";
import { answered, type CodeModeTool, defineTool, Shows } from "@earendil-works/pi-roam/v1/worker/harness";
import { BrowserView, type StepInput, TabRow, ToolsKind } from "../contract.ts";
import { browserPlugin } from "../plugin.ts";
import {
	type Answer,
	agentBrowser,
	asText,
	type BrowserOwner,
	browserName,
	dialogArgs,
	type Launch,
	launchArgs,
	startBrowser,
	tabsOf,
} from "./agent-browser.ts";
import { type AskedSites, Copying, raiseCopy } from "./copying.ts";
import { ConsoleLine, consoleOf, errorsOf, NetworkRequest, requestsOf } from "./inspecting.ts";
import type { SizeName } from "./sizes.ts";
import { type Asked, raise, Waiting } from "./waiting.ts";

/** What the tools need besides their arguments: the session, and its uploads folder where it works. */
export interface BrowserSource {
	readonly session: SessionId;
	readonly uploads: (env: ExecutionEnv, context: Context) => Promise<string>;
}

type ToolApi = Pick<Parameters<CodeModeTool["execute"]>[1], "env" | "conversationId">;

/** The description of the tools' namespace. */
export const TOOLS_DESCRIPTION =
	"Browser: a headless browser of your own (agent-browser; each subagent has another), kept between calls: open a page, snapshot it " +
	"for refs (@e1…), click and fill by ref or CSS selector, read its text, take screenshots. People watch it live in " +
	"the session's Browser pane; while one of them has taken control, each call waits until they hand it back (the " +
	"page may have changed then: snapshot again). An answer's `warning` says what else happened: a dialog blocks the " +
	"page until you answer it with `dialog`, or another tab is now the active one.";

const LABEL_MAX = 80;
const REQUESTS_MAX = 100;
const Target = described(str({ min: 1, max: 1000 }), "A ref from snapshot (`@e3`) or a CSS selector.");
const Warning = opt(str());
const ImageBlock = obj({ type: lit("image"), data: str(), mimeType: str({ max: 100 }) });

/** The tools, in the switches' order. */
export function browserTools(source: BrowserSource): readonly CodeModeTool[] {
	// The name of each ref in a browser's last snapshot, for people to read what was clicked.
	const names = new Map<string, ReadonlyMap<string, string>>();

	const ownerOf = ({ conversationId }: ToolApi): BrowserOwner => ({
		session: source.session,
		conversation: conversationKey(conversationId),
	});

	const run = async (api: ToolApi, args: readonly string[], context: Context) => {
		const where = machine(api.env);
		const owner = ownerOf(api);
		const { launch } = await untilNoDriver(owner, context);

		return agentBrowser(where, browserName(owner), [...launchArgs(launch), ...args], context);
	};

	const did = async (step: Static<typeof StepInput>, api: ToolApi, context: Context) =>
		tellStep(ownerOf(api), step, context);

	/** What people see of `target` before it is used: its name and where it is, as far as the page tells. */
	const seen = async (api: ToolApi, target: string, context: Context) => {
		const look = async (what: string): Promise<Answer> => run(api, ["get", what, target], context).catch(() => ({}));

		const box = boxOf(await look("box"));
		let label = names.get(browserName(ownerOf(api)))?.get(target.replace(/^@/, "")) ?? "";

		if (label === "") {
			label = asText((await look("text"))["text"]).trim();
		}

		return { label: shortened(label === "" ? target : label), ...(box === undefined ? {} : { box }) };
	};

	return [
		defineTool({
			name: name("open"),
			description:
				"Opens `url` in the session's browser (starting it when needed). Answers `{ title, url, warning? }`.",
			parameters: obj({ url: str({ min: 1, max: 8000 }) }),
			structuredOutputSchema: obj({ title: str(), url: str(), warning: Warning }),
			execute: async ({ url }, api, context) => {
				const env = machine(api.env);
				const owner = ownerOf(api);
				const { size, launch } = await untilNoDriver(owner, context);

				const started = await startBrowser(
					async (args) => agentBrowser(env, browserName(owner), args, context),
					size,
					launch,
				);

				const data = await run(api, ["open", "--", url], context);
				await did({ kind: "open", ...pageStep(data, url) }, api, context);

				// Only then: a subagent's every page would take the pane from the browser the people chose to watch.
				if (started) {
					await showPane(owner, context);
				}

				return answered({ title: asText(data["title"]), url: asText(data["url"]), ...warned(data) });
			},
		}),
		defineTool({
			name: name("snapshot"),
			description:
				"The page's accessibility tree with a ref (`@e1`) per element, to click or fill by. `all` includes every " +
				"element, not only interactive ones; `selector` scopes it to a CSS selector. Answers `{ snapshot }`. Take a " +
				"new one after the page changes.",
			parameters: obj({ all: opt(bool()), selector: opt(str({ min: 1, max: 1000 })) }),
			structuredOutputSchema: obj({ snapshot: str() }),
			replay: "safe",
			execute: async ({ all, selector }, api, context) => {
				const args = [
					"snapshot",
					"-c",
					...(all === true ? [] : ["-i"]),
					...(selector === undefined ? [] : ["-s", selector]),
				];

				const data = await run(api, args, context);
				names.set(browserName(ownerOf(api)), namesOf(data["refs"]));

				return answered({ snapshot: asText(data["snapshot"]) });
			},
		}),
		defineTool({
			name: name("click"),
			description: "Clicks `target`. Answers `{ warning? }`.",
			parameters: obj({ target: Target }),
			structuredOutputSchema: obj({ warning: Warning }),
			execute: async ({ target }, api, context) => {
				const step = await seen(api, target, context);
				const data = await run(api, ["click", target], context);
				await did({ kind: "click", ...step }, api, context);

				return answered(warned(data));
			},
		}),
		defineTool({
			name: name("fill"),
			description: "Clears `target` (an input) and types `text` into it. Answers `{ warning? }`.",
			parameters: obj({ target: Target, text: str({ max: 100_000 }) }),
			structuredOutputSchema: obj({ warning: Warning }),
			execute: async ({ target, text: value }, api, context) => {
				const step = await seen(api, target, context);
				const data = await run(api, ["fill", target, "--", value], context);
				await did({ kind: "fill", ...step }, api, context);

				return answered(warned(data));
			},
		}),
		defineTool({
			name: name("press"),
			description:
				"Presses `key` on the focused element: `Enter`, `Tab`, `Escape`, `Control+a`. Answers `{ warning? }`.",
			parameters: obj({ key: str({ min: 1, max: 100 }) }),
			structuredOutputSchema: obj({ warning: Warning }),
			execute: async ({ key }, api, context) => {
				const data = await run(api, ["press", key], context);
				await did({ kind: "press", label: key }, api, context);

				return answered(warned(data));
			},
		}),
		defineTool({
			name: name("wait"),
			description:
				"Waits until `text` shows on the page, `target` is there, or `ms` milliseconds passed (give one). Answers `{}`.",
			parameters: obj({
				text: opt(str({ min: 1, max: 1000 })),
				target: opt(Target),
				ms: opt(int({ min: 1, max: 60_000 })),
			}),
			structuredOutputSchema: obj({}),
			execute: async ({ text: shown, target, ms }, api, context) => {
				await run(api, ["wait", ...waitFor(shown, target, ms)], context);

				return answered({});
			},
		}),
		defineTool({
			name: name("read"),
			description: "The page's text as Markdown. Answers `{ content, url }`.",
			parameters: obj({}),
			structuredOutputSchema: obj({ content: str(), url: str() }),
			replay: "safe",
			execute: async (_args, api, context) => {
				const data = await run(api, ["read"], context);

				return answered({ content: asText(data["content"]), url: asText(data["finalUrl"]) });
			},
		}),
		defineTool({
			name: name("screenshot"),
			description:
				"Takes a screenshot of the viewport (`full`: the whole page), written to the session's uploads folder. " +
				"Answers `{ path, image }`: show it with `image(result.image)` and never print its `data`.",
			parameters: obj({ full: opt(bool()) }),
			structuredOutputSchema: obj({ path: str(), image: ImageBlock }),
			execute: async ({ full }, api, context) => {
				const env = machine(api.env);
				const folder = ok(await env.joinPath([await source.uploads(env, context), source.session], context));
				ok(await env.createDir(folder, { recursive: true }, context));
				const path = ok(await env.joinPath([folder, `browser-${String(Date.now())}.png`], context));
				await run(api, ["screenshot", path, ...(full === true ? ["--full"] : [])], context);
				const data = Buffer.from(ok(await env.readBinaryFile(path, context))).toString("base64");

				return answered({ path, image: { type: "image", data, mimeType: "image/png" } });
			},
		}),
		defineTool({
			name: name("tab"),
			description:
				"The browser's tabs: `list` them, open a `new` one (at `url`, else blank) and make it the one the other tools " +
				"act on, `switch` to `tab`, or `close` `tab` (else the active one). Answers `{ tabs }` after it, each " +
				"`{ tab, title, url, active }`; the active one is the one the other tools and the Browser pane show.",
			parameters: obj({
				action: oneOf("list", "new", "switch", "close"),
				url: opt(str({ min: 1, max: 8000 })),
				tab: opt(described(str({ min: 1, max: 100 }), "A tab's id from the list (`t2`).")),
			}),
			structuredOutputSchema: obj({ tabs: arr(TabRow) }),
			execute: async ({ action, url, tab }, api, context) => {
				const data = action === "list" ? undefined : await run(api, tabArgs(action, url, tab), context);
				const tabs = tabsOf((await run(api, ["tab", "list"], context))["tabs"]);

				if (action === "new" && data !== undefined) {
					await did({ kind: "open", ...pageStep(data, url ?? "about:blank") }, api, context);
				} else if (action === "switch") {
					const to = tabs.find(({ active }) => active);
					await did({ kind: "tab", ...pageStep(to ?? {}, tab ?? "") }, api, context);
				}

				return answered({ tabs });
			},
		}),
		defineTool({
			name: name("dialog"),
			description:
				"Answers the dialog that blocks the page (`confirm`, `prompt`): `accept` true for OK, false for Cancel; `text` " +
				"is what a prompt asked for. Without `accept` it only reads it. Answers `{ open, message? }`, the dialog now " +
				"open. Accept what can't be undone only when the person asked for it.",
			parameters: obj({ accept: opt(bool()), text: opt(str({ max: 10_000 })) }),
			structuredOutputSchema: obj({ open: bool(), message: opt(str()) }),
			execute: async ({ accept, text }, api, context) => {
				if (accept !== undefined) {
					await run(api, dialogArgs(accept, text), context);
					await did({ kind: "dialog", label: accept ? "accept" : "dismiss" }, api, context);
				}

				const now = await run(api, ["dialog", "status"], context);
				const open = now["hasDialog"] === true;

				return answered({ open, ...(open ? { message: asText(now["message"]) } : {}) });
			},
		}),
		defineTool({
			name: name("handoff"),
			description:
				"Asks a person to do in the browser what you can't or shouldn't: sign in, solve a captcha, pay, confirm what " +
				"can't be undone. Shows them a card with `reason` and returns a receipt at once. They take control, and when " +
				"they hand back, a message with their note comes to this conversation: end your turn, or go on with work that " +
				"doesn't need the browser. Never ask them for a password in the chat. No longer need it? " +
				"pi__things__workspace__withdraw({ request }).",
			parameters: obj({
				reason: described(
					str({ min: 1, max: 1000 }),
					"What they should do and what you do after it, said to them: `Sign in to Northwind, then hand back. I'll " +
						"continue on the orders page.`",
				),
			}),
			structuredOutputSchema: SessionRequestReceipt,
			execute: async ({ reason }, api, context) => {
				const { conversationId, callId } = api;

				const asked: Asked = {
					input: { reason, conversation: conversationKey(conversationId) },
					session: source.session,
					callId,
				};

				const taskId = await api.commit(
					async (tx) =>
						tx.createTask(Waiting, asked, {
							ownership: { kind: "conversation" },
							conversationId,
							background: true,
						}),
					context,
				);

				const receipt = await raise(asked, { taskId, conversationId }, context);
				await showPane(ownerOf(api), context);

				return answered(receipt);
			},
		}),
		defineTool({
			name: name("hover"),
			description: "Moves the mouse over `target`, for menus and hints that show then. Answers `{ warning? }`.",
			parameters: obj({ target: Target }),
			structuredOutputSchema: obj({ warning: Warning }),
			execute: async ({ target }, api, context) => answered(warned(await run(api, ["hover", target], context))),
		}),
		defineTool({
			name: name("select"),
			description:
				"Chooses `options` of `target` (a `<select>`), each by its value or its text; several only where the list " +
				"takes several. Answers `{ warning? }`.",
			parameters: obj({ target: Target, options: arr(str({ max: 1000 }), { min: 1, max: 100 }) }),
			structuredOutputSchema: obj({ warning: Warning }),
			execute: async ({ target, options }, api, context) => {
				const step = await seen(api, target, context);
				const data = await run(api, ["select", target, ...options], context);
				await did({ kind: "select", ...step }, api, context);

				return answered(warned(data));
			},
		}),
		defineTool({
			name: name("scroll"),
			description:
				"Scrolls the page until `target` shows, or by `by` pixels (down; up when negative). Give one. Answers `{}`.",
			parameters: obj({ target: opt(Target), by: opt(int({ min: -100_000, max: 100_000 })) }),
			structuredOutputSchema: obj({}),
			execute: async ({ target, by }, api, context) => {
				await run(api, scrollArgs(target, by), context);

				return answered({});
			},
		}),
		defineTool({
			name: name("upload"),
			description:
				"Puts the files at `paths` into `target`, a file input. Only files in the session's folder or its uploads " +
				"folder. The site gets them once the form is sent, or at once if it sends by itself. Answers `{ warning? }`.",
			parameters: obj({ target: Target, paths: arr(str({ min: 1, max: 4000 }), { min: 1, max: 20 }) }),
			structuredOutputSchema: obj({ warning: Warning }),
			execute: async ({ target, paths }, api, context) => {
				const env = machine(api.env);
				const files = await ownFiles(env, paths, [env.cwd, await source.uploads(env, context)], context);
				const data = await run(api, ["upload", target, ...files], context);
				const label = files.map((file) => file.split(/[\\/]/).at(-1)).join(", ");
				await did({ kind: "upload", label: shortened(label) }, api, context);

				return answered(warned(data));
			},
		}),
		defineTool({
			name: name("logs"),
			description:
				"What went wrong on the page since it opened: `errors`, its uncaught errors, and `console`, its last messages, " +
				"each `{ type, text }`. `clear` empties both after reading, to see only what the next step causes.",
			parameters: obj({ clear: opt(bool()) }),
			structuredOutputSchema: obj({ errors: arr(str()), console: arr(ConsoleLine) }),
			execute: async ({ clear }, api, context) => {
				const errors = errorsOf(await run(api, ["errors"], context));
				const lines = consoleOf(await run(api, ["console"], context));

				if (clear === true) {
					await run(api, ["errors", "--clear"], context);
					await run(api, ["console", "--clear"], context);
				}

				return answered({ errors, console: lines });
			},
		}),
		defineTool({
			name: name("requests"),
			description:
				"The page's last network requests, `{ method, url, type, status? }` each, without headers or bodies; no " +
				"`status` means no answer. `failed` keeps those with no answer or a status of 400 or more; `url` those whose " +
				"address contains it.",
			parameters: obj({ failed: opt(bool()), url: opt(str({ min: 1, max: 1000 })) }),
			structuredOutputSchema: obj({ requests: arr(NetworkRequest) }),
			replay: "safe",
			execute: async ({ failed, url }, api, context) => {
				const all = requestsOf(await run(api, ["network", "requests"], context));

				return answered({
					requests: all
						.filter((each) => failed !== true || each.status === undefined || each.status >= 400)
						.filter((each) => url === undefined || each.url.includes(url))
						.slice(-REQUESTS_MAX),
				});
			},
		}),
		defineTool({
			name: name("signins"),
			description:
				"Asks the device's owner to copy their sign-ins for `sites` (host names, as `vault.example.com`; with the sign-in " +
				"service's own host when it has one) from the browser they use into yours, so you browse those sites signed " +
				"in as them. Shows them a card and returns a receipt at once; when they answer, a message says how many " +
				"cookies were copied: end your turn, or go on with work that doesn't need them. You never see the cookies. " +
				"Their browser must have remote debugging on, and asks them again itself. No longer need it? " +
				"pi__things__workspace__withdraw({ request }).",
			parameters: obj({ sites: arr(str({ min: 1, max: 253, pattern: "^[A-Za-z0-9.-]+$" }), { min: 1, max: 10 }) }),
			structuredOutputSchema: SessionRequestReceipt,
			execute: async ({ sites }, api, context) => {
				const { conversationId, callId } = api;

				const asked: AskedSites = {
					input: { sites, conversation: conversationKey(conversationId) },
					session: source.session,
					callId,
				};

				const taskId = await api.commit(
					async (tx) =>
						tx.createTask(Copying, asked, {
							ownership: { kind: "conversation" },
							conversationId,
							background: true,
						}),
					context,
				);

				return answered(await raiseCopy(asked, { taskId, conversationId }, context));
			},
		}),
		defineTool({
			name: name("close"),
			description: "Closes the session's browser. Answers `{}`.",
			parameters: obj({}),
			structuredOutputSchema: obj({}),
			execute: async (_args, api, context) => {
				await run(api, ["close"], context);
				await did({ kind: "close", label: "" }, api, context);

				return answered({});
			},
		}),
	];
}

/** Waits while a person drives the browser by hand; the size its window has, or starts with, and how it starts. */
async function untilNoDriver(owner: BrowserOwner, context: Context): Promise<{ size: SizeName; launch: Launch }> {
	const { size, signIns, app } = await chord(
		async (ctx) => (await ctx.get(BrowserView, { ...owner })).free({}, ctx),
		context,
	);

	return { size, launch: { signIns, app } };
}

/** Tells the people at the browser's pane what was done. */
async function tellStep(owner: BrowserOwner, step: Static<typeof StepInput>, context: Context): Promise<void> {
	await chord(async (ctx) => (await ctx.get(BrowserView, { ...owner })).did(step, ctx), context);
}

/** Opens the Browser pane at the browser for the people viewing the session, without taking their focus. */
async function showPane({ conversation }: BrowserOwner, context: Context): Promise<void> {
	await chord(
		async (ctx) => (await ctx.get(Shows, {})).showPart({ part: browserPlugin.id("pane"), value: conversation }, ctx),
		context,
	);
}

function tabArgs(action: "new" | "switch" | "close", url: string | undefined, tab: string | undefined): string[] {
	switch (action) {
		case "new":
			return ["tab", "new", ...(url === undefined ? [] : [url])];
		case "switch":
			if (tab === undefined) {
				throw new PluginError(browserPlugin.id("tab-which"), "browser: switch needs `tab` (an id from list)");
			}

			return ["tab", tab];
		case "close":
			return ["tab", "close", ...(tab === undefined ? [] : [tab])];
	}
}

function name(tool: string): string {
	return agentTool(ToolsKind.name, tool);
}

/** The page that `data` opened, by its title, or by the address `asked` for. */
function pageStep(data: Answer, asked: string): { label: string; url: string } {
	const url = asText(data["url"]) || asked;

	return { label: shortened(asText(data["title"]) || url), url };
}

function namesOf(refs: unknown): Map<string, string> {
	return new Map(
		Object.entries((refs ?? {}) as Record<string, { name?: unknown }>).map(([ref, { name: its }]) => [
			ref,
			asText(its),
		]),
	);
}

function boxOf({ x, y, width, height }: Answer): Static<typeof StepInput>["box"] {
	return typeof x === "number" && typeof y === "number" && typeof width === "number" && typeof height === "number"
		? { x, y, width, height }
		: undefined;
}

function shortened(text: string): string {
	const line = text.split("\n")[0] ?? "";

	return line.length > LABEL_MAX ? `${line.slice(0, LABEL_MAX - 1)}…` : line;
}

function scrollArgs(target: string | undefined, by: number | undefined): string[] {
	if (target !== undefined) {
		return ["scrollintoview", target];
	}

	if (by !== undefined) {
		return ["scroll", by < 0 ? "up" : "down", String(Math.abs(by))];
	}

	throw new PluginError(browserPlugin.id("scroll-what"), "browser: scroll needs `target` or `by`");
}

/** The real paths of `paths`, refused unless each is in one of `folders`: a page could send any file away. */
async function ownFiles(
	env: ExecutionEnv,
	paths: readonly string[],
	folders: readonly string[],
	context: Context,
): Promise<string[]> {
	const real = async (path: string) => ok(await env.canonicalPath(path, context));
	const own = await Promise.all(folders.map(real));

	return Promise.all(
		paths.map(async (path) => {
			const file = await real(path);

			if (!own.some((folder) => file.startsWith(`${folder}/`) || file.startsWith(`${folder}\\`))) {
				throw new PluginError(
					browserPlugin.id("not-own-file"),
					`browser: ${path} is not in the session's folder or its uploads folder`,
				);
			}

			return file;
		}),
	);
}

function waitFor(text: string | undefined, target: string | undefined, ms: number | undefined): string[] {
	if (text !== undefined) {
		return ["--text", text];
	}

	if (target !== undefined) {
		return [target];
	}

	if (ms !== undefined) {
		return [String(ms)];
	}

	throw new PluginError(browserPlugin.id("wait-what"), "browser: wait needs `text`, `target` or `ms`");
}

function machine(env: ExecutionEnv | undefined): ExecutionEnv {
	if (env === undefined) {
		throw new PluginError(browserPlugin.id("no-machine"), "browser: the session works on no machine");
	}

	return env;
}

function warned(data: Answer): { warning?: string } {
	return typeof data["warning"] === "string" ? { warning: data["warning"] } : {};
}

function ok<T>(result: { readonly ok: true; readonly value: T } | { readonly ok: false; readonly error: Error }): T {
	if (!result.ok) {
		throw new PluginError(browserPlugin.id("file"), `browser: ${result.error.message}`);
	}

	return result.value;
}
