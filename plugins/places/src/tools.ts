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
	"Profiles and Workstreams: search and read any workstream in this Pi, keep your workstream's memory, change its repos, " +
	"references and connections, import and export places as folders of place.json files.";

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
			"Finds workstreams, also those you aren't in, whose name, path, repos, memory or config folder hold every word " +
			"of `query`. Answers only the start of each memory.",
		parameters: obj({ query: str({ min: 1, max: 200 }) }),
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
		description: "Reads one workstream, with its whole memory.",
		parameters: obj({ workstream: described(str(), "Its id, from search or your prompt.") }),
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
			"Rewrites your workstream's memory (Markdown) whole: keep what still holds, add what you learned, drop what is " +
			"stale.",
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
		description: "Adds a repo your workstream works on, cloning it if it isn't on this machine. Answers its folder.",
		parameters: obj({ repo: described(str({ min: 3, max: 500 }), "A URL or host/owner/repo.") }),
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
		description: "Takes a repo off your workstream's; its folder stays.",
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
			"Adds or updates what your workstream reads but doesn't change. Give one of: `repo` (a library, an API, docs), " +
			"cloned if it isn't on this machine; `workstream`, whose repos then show in your prompt; `url` and `name`, a page " +
			"that every session here needs (tickets, a wiki page, a dashboard), with `repo` if it is about that repo only. " +
			"What one task needs belongs in the memory. Answers the repo's folder, empty if your session may not clone here.",
		parameters: obj({
			repo: opt(described(str({ min: 3, max: 500 }), "A URL or host/owner/repo.")),
			workstream: opt(described(str({ min: 1, max: 100 }), "Its id.")),
			url: opt(described(PageUrl, "Without any secret in it.")),
			name: opt(str({ min: 1, max: 100 })),
			reason: described(str({ max: 500 }), "Why to read it, and for a page the tool that does."),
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
			"Takes a repo, a workstream or a page off your workstream's references. Give one. A repo's folder stays.",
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
			"Records for later sessions how two repos relate: `from` `kind` `to`, such as web consumes api. The same three " +
			"again replace the `note`.",
		parameters: obj({
			from: RepoIdentity,
			to: RepoIdentity,
			kind: oneOf(...CONNECTION_KINDS),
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
		description: "Removes a connection from your workstream.",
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
			"Makes places from `folder` (a path on Pi's machine, or host/owner/repo/path): its place.json becomes a profile " +
			"or workstream right below the workspace `parent`, each subfolder with a place.json one inside it. One with the " +
			"same `id` is updated instead. Needs Editor at Global.",
		parameters: obj({ folder: FolderText, parent: str() }),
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
			"Writes a profile or workstream and the places in it into `folder/<name>/`, as `import` reads them, with their " +
			"memories if `memory`. Needs Editor at Global.",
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
