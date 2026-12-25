// The agents' tools (`pedroklein__places__tools__<switch>`: the full name is the tool's, its last part the switch), each while its switch is on: search and read any
// workstream (the index), rewrite the nearest workstream's memory, add or remove its repos.
import { agentTool, arr, described, obj, str } from "@earendil-works/pi-roam/v1";
import { chord } from "@earendil-works/pi-roam/v1/worker";
import { answered, type CodeModeTool, defineTool, getThingWith } from "@earendil-works/pi-roam/v1/worker/harness";
import { IndexKind, MemoryKind, RepoIdentity, ReposKind, ToolsKind, WorkstreamSummary } from "../contract.ts";
import { held } from "./held.ts";

/** The description of the tools' namespace. */
export const TOOLS_DESCRIPTION =
	"Profiles and Workstreams: search and read any workstream in this Pi (read only, also those your session isn't " +
	"in), keep your workstream's memory, change its repos.";

/** The tools, in the switches' order. */
export function placesTools(): readonly CodeModeTool[] {
	return [search(), read(), remember(), track(), untrack()];
}

function search(): CodeModeTool {
	return defineTool({
		name: agentTool(ToolsKind.name, "search"),
		description:
			"Searches every workstream: all words of `query` must appear in its name, path, repos, memory or config " +
			"folder. Answers `{ workstreams }`, each with its id, name, path, repos, the start of its memory and its " +
			"config folder. Use it when a task touches another workstream's repos or knowledge.",
		parameters: obj({ query: described(str({ min: 1, max: 200 }), "Words to find.") }),
		structuredOutputSchema: obj({ workstreams: arr(WorkstreamSummary) }),
		replay: "safe",
		execute: async ({ query }, _api, context) =>
			answered({
				workstreams: await chord(async (ctx) => [...(await (await index(ctx)).search({ query }, ctx))], context),
			}),
	});
}

function read(): CodeModeTool {
	return defineTool({
		name: agentTool(ToolsKind.name, "read"),
		description: "Reads one workstream whole: its memory, repos, path and config folder (read its files with read).",
		parameters: obj({ workstream: described(str(), "A workstream's id, from search or your prompt.") }),
		structuredOutputSchema: WorkstreamSummary,
		replay: "safe",
		execute: async ({ workstream }, _api, context) =>
			answered(await chord(async (ctx) => (await index(ctx)).detail({ workstream }, ctx), context)),
	});
}

function remember(): CodeModeTool {
	return defineTool({
		name: agentTool(ToolsKind.name, "remember"),
		description:
			"Rewrites your workstream's memory with `text` (Markdown), whole: keep what still holds, add what you " +
			"learned, drop what is stale. Answers `{}`.",
		parameters: obj({ text: str({ max: 50_000 }) }),
		structuredOutputSchema: obj({}),
		execute: async ({ text }, _api, context) => {
			await chord(
				async (ctx) => (await getThingWith(MemoryKind, need(held.memory), "edit", ctx)).set({ text }, ctx),
				context,
			);

			return answered({});
		},
	});
}

function track(): CodeModeTool {
	return defineTool({
		name: agentTool(ToolsKind.name, "track"),
		description:
			"Adds `repo` (a URL or host/owner/repo) to your workstream's repos, cloning it with `repos clone` if it " +
			"isn't on this machine. Answers `{ path }`, its folder.",
		parameters: obj({ repo: described(str({ min: 3, max: 500 }), "A repo URL or host/owner/repo.") }),
		structuredOutputSchema: obj({ path: str() }),
		execute: async ({ repo }, _api, context) =>
			answered({
				path: await chord(
					async (ctx) => (await getThingWith(ReposKind, need(held.repos), "edit", ctx)).clone({ repo }, ctx),
					context,
				),
			}),
	});
}

function untrack(): CodeModeTool {
	return defineTool({
		name: agentTool(ToolsKind.name, "untrack"),
		description: "Removes `repo` (host/owner/repo) from your workstream's repos; its folder stays. Answers `{}`.",
		parameters: obj({ repo: RepoIdentity }),
		structuredOutputSchema: obj({}),
		execute: async ({ repo }, _api, context) => {
			await chord(
				async (ctx) => (await getThingWith(ReposKind, need(held.repos), "edit", ctx)).remove({ repo }, ctx),
				context,
			);

			return answered({});
		},
	});
}

async function index(ctx: Parameters<typeof getThingWith>[3]) {
	return getThingWith(IndexKind, need(held.index), "read", ctx);
}

function need<T>(id: T | undefined): T {
	if (id === undefined) {
		throw new Error("You aren't in a workstream here (or the index isn't reachable).");
	}

	return id;
}
