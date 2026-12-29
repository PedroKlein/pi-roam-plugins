// The agents' tools (`pedroklein__places__tools__<switch>`: the full name is the tool's, its last part the switch), each while its switch is on: search and read any
// workstream (the index), rewrite the nearest workstream's memory, add or remove its repos.
import { agentTool, arr, bool, described, obj, oneOf, opt, str } from "@earendil-works/pi-roam/v1";
import { chord } from "@earendil-works/pi-roam/v1/worker";
import { answered, type CodeModeTool, defineTool, getThingWith } from "@earendil-works/pi-roam/v1/worker/harness";
import {
	CONNECTION_KINDS,
	ExportReport,
	FolderText,
	ImportReport,
	IndexKind,
	MemoryKind,
	PageUrl,
	RepoIdentity,
	ReposKind,
	ToolsKind,
	WorkstreamSummary,
} from "../contract.ts";
import { held } from "./held.ts";
import { identityOf } from "./identity.ts";

/** The description of the tools' namespace. */
export const TOOLS_DESCRIPTION =
	"Profiles and Workstreams: search and read any workstream in this Pi (read only, also those your session isn't " +
	"in), keep your workstream's memory, change its repos, references and connections, import and export places as " +
	"folders of place.json files.";

/** The tools, in the switches' order. */
export function placesTools(): readonly CodeModeTool[] {
	return [
		search(),
		read(),
		remember(),
		track(),
		untrack(),
		reference(),
		unreference(),
		connect(),
		disconnect(),
		importTool(),
		exportTool(),
	];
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
		execute: async ({ workstream }, _api, context) => {
			const summary = await chord(async (ctx) => (await index(ctx)).detail({ workstream }, ctx), context);

			if (held.memory?.workstream === workstream) {
				held.memory.shown = summary.memory;
			}

			return answered(summary);
		},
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
				async (ctx) =>
					(await getThingWith(MemoryKind, need(held.memory?.thing), "edit", ctx)).set(
						{ text, base: held.memory?.shown ?? "" },
						ctx,
					),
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
			"isn't on this machine. Answers `{ path }`, its folder. Refused when your session may not use Pi's machine: " +
			"then an Editor of the workstream has to add it.",
		parameters: obj({ repo: described(str({ min: 3, max: 500 }), "A repo URL or host/owner/repo.") }),
		structuredOutputSchema: obj({ path: str() }),
		execute: async ({ repo }, _api, context) =>
			answered({
				path: await chord(
					async (ctx) => (await getThingWith(ReposKind, need(held.repos), "find", ctx)).clone({ repo }, ctx),
					context,
				),
			}),
	});
}

function untrack(): CodeModeTool {
	return defineTool({
		name: agentTool(ToolsKind.name, "untrack"),
		description:
			"Removes `repo` (host/owner/repo) from your workstream's repos; its folder stays. Refused when your session may " +
			"not use Pi's machine: then an Editor of the workstream has to. Answers `{}`.",
		parameters: obj({ repo: RepoIdentity }),
		structuredOutputSchema: obj({}),
		execute: async ({ repo }, _api, context) => {
			await chord(
				async (ctx) => (await getThingWith(ReposKind, need(held.repos), "find", ctx)).remove({ repo }, ctx),
				context,
			);

			return answered({});
		},
	});
}

function reference(): CodeModeTool {
	return defineTool({
		name: agentTool(ToolsKind.name, "reference"),
		description:
			"Adds `repo` (a URL or host/owner/repo) to your workstream's references, with `reason`: a repo kept on this " +
			"machine for reading (an API, a library, docs), not worked on. Clones it with `repos clone` if it isn't " +
			"here; adding it again updates the reason. Answers `{ path }`, its folder: empty, and nothing cloned, when your " +
			"session may not use Pi's machine. Give `workstream` (another " +
			"workstream's id, from search or your prompt) instead of `repo` to reference that workstream: its repos " +
			"then show in your prompt. Give `url` and `name` instead to reference a page (a ticket project, a wiki page, " +
			"a dashboard) that every session here needs; one a single task needs belongs in the memory. " +
			"Add `repo` when the page is about that repo only; the same `url` again replaces what it said. Answers " +
			'`{ path: "" }` for both.',
		parameters: obj({
			repo: opt(described(str({ min: 3, max: 500 }), "A repo URL or host/owner/repo.")),
			workstream: opt(described(str({ min: 1, max: 100 }), "Another workstream's id.")),
			url: opt(described(PageUrl, "A page's address, without any secret in it.")),
			name: opt(described(str({ min: 1, max: 100 }), "The page's name, with `url`.")),
			reason: described(
				str({ max: 500 }),
				"Why it's referenced, e.g. 'Roam API and built-in plugins', and for a page the tool that reads it.",
			),
		}),
		structuredOutputSchema: obj({ path: str() }),
		execute: async ({ repo, workstream, url, name, reason }, _api, context) => {
			const target = oneTarget({ repo: url === undefined ? repo : undefined, workstream, url });
			const about = repo === undefined ? undefined : identityOf(repo);

			if (target.kind === "url" && name === undefined) {
				throw new Error("Give the page's `name` with `url`.");
			}

			if (target.kind === "url" && repo !== undefined && about === undefined) {
				throw new Error(`Not a repo URL or host/owner/repo: ${repo}`);
			}

			return answered({
				path: await chord(async (ctx) => {
					const repos = await getThingWith(ReposKind, need(held.repos), "find", ctx);

					if (target.kind === "workstream") {
						await repos.referWorkstream({ workstream: target.id, reason }, ctx);

						return "";
					}

					if (target.kind === "url") {
						await repos.referLink(
							{ url: target.id, name: name ?? "", reason, ...(about !== undefined && { repo: about }) },
							ctx,
						);

						return "";
					}

					return repos.refer({ repo: target.id, reason }, ctx);
				}, context),
			});
		},
	});
}

function unreference(): CodeModeTool {
	return defineTool({
		name: agentTool(ToolsKind.name, "unreference"),
		description:
			"Removes `repo` (host/owner/repo) from your workstream's references; its folder stays. With `workstream` " +
			"instead, stops referencing that workstream; with `url`, that page. Answers `{}`.",
		parameters: obj({ repo: opt(RepoIdentity), workstream: opt(str({ min: 1, max: 100 })), url: opt(PageUrl) }),
		structuredOutputSchema: obj({}),
		execute: async ({ repo, workstream, url }, _api, context) => {
			const target = oneTarget({ repo, workstream, url });

			await chord(async (ctx) => {
				const repos = await getThingWith(ReposKind, need(held.repos), "edit", ctx);

				switch (target.kind) {
					case "workstream":
						return repos.unreferWorkstream({ workstream: target.id }, ctx);
					case "url":
						return repos.unreferLink({ url: target.id }, ctx);
					case "repo":
						return repos.unrefer({ repo: target.id }, ctx);
				}
			}, context);

			return answered({});
		},
	});
}

type Target = "repo" | "workstream" | "url";

/** The one of `repo`, `workstream` and `url` given. */
function oneTarget(given: Readonly<Record<Target, string | undefined>>): {
	readonly kind: Target;
	readonly id: string;
} {
	const [target, ...more] = (["repo", "workstream", "url"] as const).flatMap((kind) => {
		const id = given[kind];

		return id === undefined ? [] : [{ kind, id }];
	});

	if (target === undefined || more.length > 0) {
		throw new Error("Give one of `repo`, `workstream` and `url`.");
	}

	return target;
}

function connect(): CodeModeTool {
	return defineTool({
		name: agentTool(ToolsKind.name, "connect"),
		description:
			"Records how two repos relate, read `from` `kind` `to` (e.g. my-pi depends-on pi-roam-plugins), with an " +
			"optional `note`, in your workstream; the same from, kind and to again updates the note. Use it for " +
			"relations a later session needs to know, between repos or references. Answers `{}`.",
		parameters: obj({
			from: RepoIdentity,
			to: RepoIdentity,
			kind: described(oneOf(...CONNECTION_KINDS), "How `from` relates to `to`."),
			note: opt(str({ max: 500 })),
		}),
		structuredOutputSchema: obj({}),
		execute: async ({ from, to, kind, note }, _api, context) => {
			await chord(
				async (ctx) =>
					(await getThingWith(ReposKind, need(held.repos), "edit", ctx)).connect(
						{ from, to, kind, note: note ?? "" },
						ctx,
					),
				context,
			);

			return answered({});
		},
	});
}

function disconnect(): CodeModeTool {
	return defineTool({
		name: agentTool(ToolsKind.name, "disconnect"),
		description: "Removes the connection `from` `kind` `to` from your workstream. Answers `{}`.",
		parameters: obj({ from: RepoIdentity, to: RepoIdentity, kind: oneOf(...CONNECTION_KINDS) }),
		structuredOutputSchema: obj({}),
		execute: async ({ from, to, kind }, _api, context) => {
			await chord(
				async (ctx) =>
					(await getThingWith(ReposKind, need(held.repos), "edit", ctx)).disconnect({ from, to, kind }, ctx),
				context,
			);

			return answered({});
		},
	});
}

function importTool(): CodeModeTool {
	return defineTool({
		name: agentTool(ToolsKind.name, "import"),
		description:
			"Imports places from `folder` (on Pi's machine; `~/…` or `host/owner/repo/…` inside a local repo): its " +
			"place.json becomes a profile or workstream right below `parent` (a workspace id), each subfolder with a " +
			"place.json one inside it, each with its folder as config folder. A place imported before (same place.json " +
			"`id`) is updated instead. Needs Editor at Global. Answers `{ workspace, made, updated, problems }`.",
		parameters: obj({ folder: FolderText, parent: described(str(), "The workspace the top place goes in.") }),
		structuredOutputSchema: ImportReport,
		execute: async ({ folder, parent }, _api, context) =>
			answered(
				await chord(
					async (ctx) =>
						(await getThingWith(IndexKind, need(held.index), "files", ctx)).importFolder({ folder, parent }, ctx),
					context,
				),
			),
	});
}

function exportTool(): CodeModeTool {
	return defineTool({
		name: agentTool(ToolsKind.name, "export"),
		description:
			"Exports a profile or workstream (`workspace`) and the places in it into `folder/<name>/`: place.json (id, " +
			"kind, name, repos, the config folder's settings), instructions.md, skills/ and, with `memory`, memory.md. " +
			"Needs Editor at Global. Answers `{ folders }`.",
		parameters: obj({ workspace: str(), folder: FolderText, memory: opt(bool()) }),
		structuredOutputSchema: ExportReport,
		execute: async ({ workspace, folder, memory }, _api, context) =>
			answered(
				await chord(
					async (ctx) =>
						(await getThingWith(IndexKind, need(held.index), "files", ctx)).exportPlace(
							memory === undefined ? { workspace, folder } : { workspace, folder, memory },
							ctx,
						),
					context,
				),
			),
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
