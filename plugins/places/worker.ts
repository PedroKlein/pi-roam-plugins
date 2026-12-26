// The plugin on a session's worker: the prompt sections (config folders, memory, repos), the agents' tools as one
// switchable set, and the make tools of the two workspace kinds.
import { arr, defineFacet, obj, opt, str, WorkspaceId } from "@earendil-works/pi-roam/v1";
import { chord } from "@earendil-works/pi-roam/v1/worker";
import {
	answered,
	type CodeModeTool,
	defineTool,
	makeWorkspaceAsAgents,
	type SessionObjects,
	switchedTools,
	switchesTools,
	thingHarness,
	WORKSPACE_FROM,
	workspaceTools,
} from "@earendil-works/pi-roam/v1/worker/harness";
import {
	ConfigKind,
	FolderText,
	IndexKind,
	MemoryKind,
	Profile,
	RepoIdentity,
	ReposKind,
	TOOL_SWITCHES,
	ToolsKind,
	Workstream,
} from "./contract.ts";
import { held } from "./src/held.ts";
import { configSection, memorySection, reposSection, skillsSection } from "./src/sections.ts";
import { placesTools, TOOLS_DESCRIPTION } from "./src/tools.ts";

export default defineFacet((_host, self) => {
	thingHarness(self, ConfigKind, (things) => ({ prompt: [skillsSection(things), configSection(things)] }));

	thingHarness(self, MemoryKind, (things) => {
		const nearest = things.at(-1);

		held.memory =
			nearest === undefined ? undefined : { thing: nearest.thing, workstream: nearest.workspace, shown: "" };

		return { prompt: [memorySection(things)] };
	});

	thingHarness(self, ReposKind, (things) => {
		held.repos = things.at(-1)?.thing;

		return { prompt: [reposSection(things)] };
	});

	thingHarness(self, IndexKind, (things) => {
		held.index = things.at(-1)?.thing;

		return {};
	});

	switchedTools(self, ToolsKind, placesTools());

	switchesTools(self, ToolsKind, {
		description: TOOLS_DESCRIPTION,
		names: TOOL_SWITCHES,
		seed: "Profiles and Workstreams",
	});

	workspaceTools(self, Profile, {
		description:
			"Profiles: a context (Work, Quick…) whose config folder reaches every session below it; no folder of its own.",
		tools: ({ here }) => [makeProfile(here)],
	});

	workspaceTools(self, Workstream, {
		description: "Workstreams: a logical grouping of work with its own memory and repos; no folder of its own.",
		tools: ({ here }) => [makeWorkstream(here)],
	});
});

function makeProfile(here: SessionObjects["here"]): CodeModeTool {
	return defineTool({
		name: "make",
		description:
			`Makes a profile right below a place (${WORKSPACE_FROM}): with a \`configFolder\` (instructions.md, skills/, ` +
			"place.json), else with `instructions`. Answers `{ workspace }`.",
		parameters: obj({
			workspace: WorkspaceId,
			name: str({ min: 1, max: 200 }),
			configFolder: opt(FolderText),
			instructions: opt(str()),
		}),
		structuredOutputSchema: obj({ workspace: WorkspaceId }),
		execute: async ({ workspace, name, ...input }, _api, context) =>
			answered({
				workspace: await chord(
					async (ctx) => makeWorkspaceAsAgents(here, workspace, Profile, { name, input }, ctx),
					context,
				),
			}),
	});
}

function makeWorkstream(here: SessionObjects["here"]): CodeModeTool {
	return defineTool({
		name: "make",
		description:
			`Makes a workstream right below a profile or workstream (${WORKSPACE_FROM}), with its \`repos\` ` +
			"(host/owner/repo) and a `configFolder` or `instructions`. Answers `{ workspace }`.",
		parameters: obj({
			workspace: WorkspaceId,
			name: str({ min: 1, max: 200 }),
			configFolder: opt(FolderText),
			instructions: opt(str()),
			repos: opt(arr(RepoIdentity)),
		}),
		structuredOutputSchema: obj({ workspace: WorkspaceId }),
		execute: async ({ workspace, name, ...input }, _api, context) =>
			answered({
				workspace: await chord(
					async (ctx) => makeWorkspaceAsAgents(here, workspace, Workstream, { name, input }, ctx),
					context,
				),
			}),
	});
}
