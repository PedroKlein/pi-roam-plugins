// The agents' tools (`pedroklein__browser__tools__<switch>`), each a thin call of agent-browser in the session's own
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
	type Static,
	str,
} from "@earendil-works/pi-roam/v1";
import { chord, type ExecutionEnv } from "@earendil-works/pi-roam/v1/worker";
import { answered, type CodeModeTool, defineTool, Shows } from "@earendil-works/pi-roam/v1/worker/harness";
import { BrowserView, ToolsKind } from "../contract.ts";
import { browserPlugin } from "../plugin.ts";
import { type Answer, agentBrowser, dialogArgs } from "./agent-browser.ts";

/** What the tools need besides their arguments: the session, and its uploads folder where it works. */
export interface BrowserSource {
	readonly session: string;
	readonly uploads: (env: ExecutionEnv, context: Context) => Promise<string>;
}

/** The description of the tools' namespace. */
export const TOOLS_DESCRIPTION =
	"Browser: a headless browser of this session's own (agent-browser), kept between calls: open a page, snapshot it " +
	"for refs (@e1…), click and fill by ref or CSS selector, read its text, take screenshots. People watch it live in " +
	"the session's Browser pane; while one of them has taken control, each call waits until they hand it back (the " +
	"page may have changed then: snapshot again). An answer's `warning` says what else happened: a dialog blocks the " +
	"page until you answer it with `dialog`, or another tab is now the active one.";

const Target = described(str({ min: 1, max: 1000 }), "A ref from snapshot (`@e3`) or a CSS selector.");
const Warning = opt(str());
const Tab = obj({ tab: str(), title: str(), url: str(), active: bool() });
const ImageBlock = obj({ type: lit("image"), data: str(), mimeType: str({ max: 100 }) });

/** The tools, in the switches' order. */
export function browserTools(source: BrowserSource): readonly CodeModeTool[] {
	const run = async (env: ExecutionEnv | undefined, args: readonly string[], context: Context) => {
		const where = machine(env);

		await untilNoDriver(source.session, context);

		return agentBrowser(where, source.session, args, context);
	};

	return [
		defineTool({
			name: name("open"),
			description:
				"Opens `url` in the session's browser (starting it when needed). Answers `{ title, url, warning? }`.",
			parameters: obj({ url: str({ min: 1, max: 8000 }) }),
			structuredOutputSchema: obj({ title: str(), url: str(), warning: Warning }),
			execute: async ({ url }, api, context) => {
				const data = await run(api.env, ["open", "--", url], context);

				await showPane(context);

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

				return answered({ snapshot: asText((await run(api.env, args, context))["snapshot"]) });
			},
		}),
		defineTool({
			name: name("click"),
			description: "Clicks `target`. Answers `{ warning? }`.",
			parameters: obj({ target: Target }),
			structuredOutputSchema: obj({ warning: Warning }),
			execute: async ({ target }, api, context) => answered(warned(await run(api.env, ["click", target], context))),
		}),
		defineTool({
			name: name("fill"),
			description: "Clears `target` (an input) and types `text` into it. Answers `{ warning? }`.",
			parameters: obj({ target: Target, text: str({ max: 100_000 }) }),
			structuredOutputSchema: obj({ warning: Warning }),
			execute: async ({ target, text: value }, api, context) =>
				answered(warned(await run(api.env, ["fill", target, "--", value], context))),
		}),
		defineTool({
			name: name("press"),
			description:
				"Presses `key` on the focused element: `Enter`, `Tab`, `Escape`, `Control+a`. Answers `{ warning? }`.",
			parameters: obj({ key: str({ min: 1, max: 100 }) }),
			structuredOutputSchema: obj({ warning: Warning }),
			execute: async ({ key }, api, context) => answered(warned(await run(api.env, ["press", key], context))),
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
				await run(api.env, ["wait", ...waitFor(shown, target, ms)], context);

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
				const data = await run(api.env, ["read"], context);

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
				await run(env, ["screenshot", path, ...(full === true ? ["--full"] : [])], context);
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
			structuredOutputSchema: obj({ tabs: arr(Tab) }),
			execute: async ({ action, url, tab }, api, context) => {
				if (action !== "list") {
					await run(api.env, tabArgs(action, url, tab), context);
				}

				return answered({ tabs: tabsOf((await run(api.env, ["tab", "list"], context))["tabs"]) });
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
					await run(api.env, dialogArgs(accept, text), context);
				}

				const now = await run(api.env, ["dialog", "status"], context);
				const open = now["hasDialog"] === true;

				return answered({ open, ...(open ? { message: asText(now["message"]) } : {}) });
			},
		}),
		defineTool({
			name: name("close"),
			description: "Closes the session's browser. Answers `{}`.",
			parameters: obj({}),
			structuredOutputSchema: obj({}),
			execute: async (_args, api, context) => {
				await run(api.env, ["close"], context);

				return answered({});
			},
		}),
	];
}

/** Waits while a person drives the session's browser by hand. */
async function untilNoDriver(session: string, context: Context): Promise<void> {
	await chord(async (ctx) => (await ctx.get(BrowserView, { session: session as SessionId })).free({}, ctx), context);
}

/** Opens the Browser pane for the people viewing the session, without taking their focus. */
async function showPane(context: Context): Promise<void> {
	await chord(
		async (ctx) => (await ctx.get(Shows, {})).showPart({ part: browserPlugin.id("pane"), value: "" }, ctx),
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

function tabsOf(value: Answer[string]): Static<typeof Tab>[] {
	if (!Array.isArray(value)) {
		return [];
	}

	return value.map((row: unknown) => {
		const tab = (typeof row === "object" && row !== null ? row : {}) as Record<string, unknown>;

		return {
			tab: asText(tab["tabId"]),
			title: asText(tab["title"]),
			url: asText(tab["url"]),
			active: tab["active"] === true,
		};
	});
}

function name(tool: string): string {
	return agentTool(ToolsKind.name, tool);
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

function asText(value: Answer[string]): string {
	return typeof value === "string" ? value : "";
}

function ok<T>(result: { readonly ok: true; readonly value: T } | { readonly ok: false; readonly error: Error }): T {
	if (!result.ok) {
		throw new PluginError(browserPlugin.id("file"), `browser: ${result.error.message}`);
	}

	return result.value;
}
