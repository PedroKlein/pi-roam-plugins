// Applies a config folder's `place.json` to its place: makes Roam's own items it asks for (MCP servers, prompt
// switches, agent tool switches, a model in Session defaults), remakes one whose entry changed, and removes the ones it
// made whose entry went. Items people made by hand are never touched. Server code only.
import {
	type AnyKind,
	agentKind,
	type Ctx,
	mayMake,
	type PiRoamPrincipal,
	type Reference,
	type Static,
	type ThingId,
	Workspace,
	type WorkspaceId,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import { MessagesKind } from "@earendil-works/pi-roam/v1/agent-to-agent";
import { ContextToolsKind } from "@earendil-works/pi-roam/v1/context";
import { PluginToolsKind } from "@earendil-works/pi-roam/v1/control";
import { DocsToolsKind } from "@earendil-works/pi-roam/v1/docs";
import { CodemodeKind, type ModelChoice, PlacesToolsKind } from "@earendil-works/pi-roam/v1/harness";
import { McpServerKind } from "@earendil-works/pi-roam/v1/mcp";
import { ModelToolsKind } from "@earendil-works/pi-roam/v1/model-tools";
import { PortsKind } from "@earendil-works/pi-roam/v1/ports";
import { AgentsFilesKind, InstructionsKind, SkillsKind, TemplatesKind } from "@earendil-works/pi-roam/v1/prompt";
import { makeThing, Things } from "@earendil-works/pi-roam/v1/server";
import { nearestDefaults } from "@earendil-works/pi-roam/v1/server/sessions";
import { SessionDefaultsKind } from "@earendil-works/pi-roam/v1/sessions";
import { SubagentToolsKind } from "@earendil-works/pi-roam/v1/subagents";
import { TerminalToolsKind } from "@earendil-works/pi-roam/v1/terminals";
import { CodingToolsKind } from "@earendil-works/pi-roam/v1/tools";
import { ReviewToolsKind } from "@earendil-works/pi-roam/v1/vcs";
import { type ApplyReport, ToolsKind } from "../contract.ts";
import { placesPlugin } from "../plugin.ts";
import { readInstructions, readPlaceJson } from "./machine.ts";
import { fingerprintOf, instructionsItem, parsePlaceFile, type WantedItem } from "./place-file.ts";
import { livePlace, modelChoice, thingAt } from "./roam.ts";
import { type ManagedRow, PlacesStore } from "./store.ts";
import { presentRows } from "./visible.ts";

/**
 * The agent tools kinds `place.json`'s `tools` may switch, by their tools' namespace: the kind, its things' name, and
 * whether it has an `enabled` switch of its own.
 */
const TOOL_KINDS: ReadonlyMap<string, { readonly Kind: AnyKind; readonly name: string; readonly enabled: boolean }> =
	new Map(
		(
			[
				[CodingToolsKind, "Coding tools", false],
				[TerminalToolsKind, "Terminal tools", false],
				[SubagentToolsKind, "Subagents", true],
				[CodemodeKind, "Code mode", true],
				[PlacesToolsKind, "Places and things", false],
				[PluginToolsKind, "Plugin tools", false],
				[ModelToolsKind, "Model tools", false],
				[MessagesKind, "Agent to agent", false],
				[ContextToolsKind, "Context tools", false],
				[DocsToolsKind, "Docs", false],
				[PortsKind, "Port forwards", false],
				[ReviewToolsKind, "Review tools", false],
				[ToolsKind, "Profiles and Workstreams", false],
			] as const
		).map(([Kind, name, enabled]) => [agentKind(Kind.name), { Kind, name, enabled }]),
	);

type Store = Reference<typeof PlacesStore>;
type Managed = Static<typeof ManagedRow>;
type Report = Static<typeof ApplyReport>;

/** What the plugin writes places with. */
export interface Deps {
	readonly things: Reference<typeof Things>;
	readonly store: Store;
}

export async function depsOf(ctx: Ctx<PiRoamPrincipal>): Promise<Deps> {
	return { things: await ctx.get(Things, {}), store: await ctx.get(PlacesStore, {}) };
}

/** Applies the place's `place.json` and keeps the report on its config; `undefined` when it has no config folder. */
export async function applyConfig(
	workspace: WorkspaceId,
	deps: Deps,
	ctx: Ctx<PiRoamPrincipal>,
): Promise<Report | undefined> {
	const [config] = await deps.store.configAt({ workspace }, ctx);

	if (config === undefined) {
		return undefined;
	}

	const report = await applyPlaceFile({ workspace, folder: config.folder }, deps, ctx);
	await deps.store.setReport({ thing: config.thing, report }, ctx);

	return report;
}

/** Makes the place's items match `place.json` in `folder`; what it did and what it couldn't. */
export async function applyPlaceFile(
	{ workspace, folder }: { readonly workspace: WorkspaceId; readonly folder: string },
	{ things, store }: Deps,
	ctx: Ctx<PiRoamPrincipal>,
): Promise<Report> {
	const at = Date.now();
	const parsed = parsePlaceFile((await readPlaceJson(folder)) ?? "{}");
	const instructions = instructionsItem(await readInstructions(folder).catch(() => ""), await nameOf(workspace, ctx));
	const items = instructions === undefined ? parsed.items : [instructions, ...parsed.items];
	const problems = [...parsed.problems];
	const applied: string[] = [];
	const made = new Map((await store.managedOf({ workspace }, ctx)).map((row) => [row.key, row]));

	for (const item of items) {
		const key = keyOf(workspace, item);
		const before = made.get(key);
		made.delete(key);

		try {
			applied.push(...(await applyItem(item, workspace, before, { things, store }, ctx)));
		} catch (error) {
			problems.push(`${labelOf(item)}: ${error instanceof Error ? error.message : String(error)}`);
		}
	}

	if ((await store.kindOf({ workspace }, ctx)) === "workstream") {
		await store.setFollow({ workspace, own: items.some((item) => item.kind === "defaults") }, ctx);
	}

	for (const gone of made.values()) {
		try {
			await removeItem(gone, { things, store }, ctx);
			applied.push(`removed ${gone.key.slice(workspace.length + 1)}`);
		} catch (error) {
			problems.push(`${gone.key}: ${error instanceof Error ? error.message : String(error)}`);
		}
	}

	try {
		applied.push(...(await followModels(workspace, store, ctx)));
	} catch (error) {
		problems.push(`Models below: ${error instanceof Error ? error.message : String(error)}`);
	}

	return { at, applied, problems };
}

/**
 * Makes the place's Instructions item match `text`, its `instructions.md`, and applies nothing else of the folder: this
 * runs as the server, with each prompt, and agents may write `place.json`.
 */
export async function keepInstructions(
	{ workspace, text }: { readonly workspace: WorkspaceId; readonly text: string },
	deps: Deps,
	root: Ctx<PiRoamPrincipal>,
): Promise<void> {
	const item = instructionsItem(text, await nameOf(workspace, root));
	const key = item === undefined ? undefined : keyOf(workspace, item);
	let before: Managed | undefined;

	for (const row of await deps.store.managedOf({ workspace }, root)) {
		if (row.key === key) {
			before = row;
		} else if (row.key.startsWith(`${workspace}:instructions:`)) {
			await removeItem(row, deps, root);
		}
	}

	if (item !== undefined) {
		await applyItem(item, workspace, before, deps, root);
	}
}

const keyOf = (workspace: string, item: WantedItem): string => `${workspace}:${item.kind}:${item.name}`;

/** Makes `item` at the place, or makes it again when it isn't what made `before`; the lines to report. */
async function applyItem(
	item: WantedItem,
	workspace: WorkspaceId,
	before: Managed | undefined,
	{ things, store }: Deps,
	ctx: Ctx<PiRoamPrincipal>,
): Promise<string[]> {
	const key = keyOf(workspace, item);
	const fingerprint = fingerprintOf(item);

	if (before?.fingerprint === fingerprint) {
		return [];
	}

	if (item.kind === "tools") {
		await checkTools(item.name, item.input, workspace, ctx);
	}

	const model = item.kind === "defaults" ? await modelChoice(item.input, workspace, ctx) : undefined;

	if (model !== undefined && before === undefined) {
		const own = await thingAt(SessionDefaultsKind, workspace, ctx);

		if (own !== undefined) {
			// The place's own Session defaults (a workstream's, made with it): its model follows the file.
			return setModel(own, model, ctx);
		}
	}

	if (before !== undefined) {
		await things.remove({ thing: before.thing as ThingId }, ctx);
	}

	const thing = await makeItem(things, workspace, item, `${key}:${hashOf(fingerprint)}`, model, ctx);
	await store.putManaged({ key, workspace, thing, fingerprint }, ctx);

	return [`${before === undefined ? "made" : "changed"} ${labelOf(item)}`];
}

async function removeItem({ key, thing }: Managed, { things, store }: Deps, ctx: Ctx<PiRoamPrincipal>): Promise<void> {
	await things.remove({ thing: thing as ThingId }, ctx);
	await store.dropManaged({ key }, ctx);
}

/** What an Instructions item is named after: its place. */
async function nameOf(workspace: WorkspaceId, ctx: Ctx<PiRoamPrincipal>): Promise<string> {
	return (await livePlace(workspace, ctx))?.name ?? "instructions.md";
}

/**
 * Gives every workstream at or below `root` whose model isn't its own the model above it, top down: its own Session
 * defaults (made with it, for its first repo's folder) would otherwise keep the model it was made with. A model set
 * by hand (neither the one given last nor the one above) is left as it is, as is one its `place.json` sets.
 */
async function followModels(root: WorkspaceId, store: Store, ctx: Ctx<PiRoamPrincipal>): Promise<string[]> {
	// Without those still being made, which are stored before they exist: their own apply follows.
	const rows = await presentRows(await store.all({}, ctx), ctx);
	const lines: string[] = [];
	const queue: string[] = [root];

	for (let at = queue.shift(); at !== undefined; at = queue.shift()) {
		queue.push(...rows.filter((r) => r.parent === at).map((r) => r.workspace));
		const row = rows.find((r) => r.workspace === at);

		if (row?.kind !== "workstream") {
			continue;
		}

		const follow = await store.followOf({ workspace: at }, ctx);
		const own = follow.own ? undefined : await thingAt(SessionDefaultsKind, at as WorkspaceId, ctx);
		const edit = own === undefined ? undefined : withTicks(own, "edit");

		if (edit === undefined) {
			continue;
		}

		const now = JSON.stringify(edit.defaults.value.model);
		const above = (await nearestDefaults(row.parent as WorkspaceId, ctx)).model;
		const wanted = JSON.stringify(above);

		if (now !== wanted && follow.last !== "" && now !== follow.last) {
			continue;
		}

		if (now !== wanted && above !== null) {
			await edit.setFields({ model: above }, ctx);
			lines.push(`${row.name}: model ${above.model}, from above`);
		}

		await store.setFollow({ workspace: at, last: wanted }, ctx);
	}

	return lines;
}

async function makeItem(
	things: Reference<typeof Things>,
	workspace: WorkspaceId,
	item: WantedItem,
	key: string,
	model: ModelChoice | undefined,
	ctx: Ctx<PiRoamPrincipal>,
): Promise<string> {
	const by = { kind: "plugin", plugin: placesPlugin.name } as const;
	const common = { workspace, name: item.name, by, key };

	switch (item.kind) {
		case "mcp":
			return (await makeThing(things, McpServerKind, { ...common, input: item.input }, ctx)).thing;
		case "skills":
			return (await makeThing(things, SkillsKind, { ...common, input: item.input }, ctx)).thing;
		case "agents-files":
			return (await makeThing(things, AgentsFilesKind, { ...common, input: item.input }, ctx)).thing;
		case "templates":
			return (await makeThing(things, TemplatesKind, { ...common, input: item.input }, ctx)).thing;
		case "instructions":
			return (await makeThing(things, InstructionsKind, { ...common, input: item.input }, ctx)).thing;
		case "tools": {
			const { Kind, name } = toolKind(item.name);

			// The kind is checked by `checkTools`; its input schema by the store.
			return (
				await makeThing(
					things,
					Kind as typeof CodingToolsKind,
					{ ...common, name, input: item.input as never },
					ctx,
				)
			).thing;
		}

		case "defaults": {
			const parent = (await livePlace(workspace, ctx))?.parent ?? "";
			const above = await nearestDefaults(parent as WorkspaceId, ctx);
			const defaults = { ...above, model: model ?? above.model };

			return (await makeThing(things, SessionDefaultsKind, { ...common, input: { defaults } }, ctx)).thing;
		}
	}
}

function toolKind(namespace: string): { readonly Kind: AnyKind; readonly name: string; readonly enabled: boolean } {
	const kind = TOOL_KINDS.get(namespace);

	if (kind === undefined) {
		throw new Error(`no agent tools here are named ${namespace} (these are: ${[...TOOL_KINDS.keys()].join(", ")})`);
	}

	return kind;
}

/**
 * Refuses tool switches the caller may not set at `workspace`: a kind not known, `enabled` on a kind without it, or
 * switches the caller may neither make there nor edit (people at Editor, agents at Admin: they change what agents may do).
 */
async function checkTools(
	namespace: string,
	input: { readonly enabled?: boolean },
	workspace: WorkspaceId,
	ctx: Ctx<PiRoamPrincipal>,
): Promise<void> {
	const { Kind, enabled } = toolKind(namespace);

	if (input.enabled !== undefined && !enabled) {
		throw new Error(`${namespace} has no "enabled" switch: switch its tools one by one`);
	}

	const held = await ctx.get(Workspace, { workspace });
	const makes = held.makes?.value;

	if (makes !== undefined && mayMake(makes, Kind)) {
		return;
	}

	// Every agent tools kind has an Edit tick (`AgentTools`): one kind's type stands for them all.
	const here = await thingAt(Kind as typeof CodingToolsKind, workspace, ctx);

	if (here === undefined || withTicks(here, "edit") === undefined) {
		throw new Error("you may not switch agent tools here (people need Editor, agents Admin)");
	}
}

/** Sets `ref`'s model to `model` unless it has it; the line to report. */
async function setModel(
	ref: Reference<typeof SessionDefaultsKind.contract>,
	model: ModelChoice,
	ctx: Ctx<PiRoamPrincipal>,
): Promise<string[]> {
	const edit = withTicks(ref, "edit");

	if (edit === undefined) {
		throw new Error("you may not change this place's Session defaults");
	}

	const now = edit.defaults.value.model;

	if (now?.provider === model.provider && now.model === model.model && now.thinking === model.thinking) {
		return [];
	}

	await edit.setFields({ model }, ctx);

	return [`set the model of Session defaults to ${model.model}`];
}

function labelOf(item: WantedItem): string {
	switch (item.kind) {
		case "mcp":
			return `MCP server ${item.name}`;
		case "defaults":
			return `Session defaults (${item.input.model})`;
		case "tools":
			return `Tool switches ${item.name}`;
		case "instructions":
			return "Instructions from instructions.md";
		case "skills":
		case "agents-files":
		case "templates":
			return item.name;
	}
}

/** A short hash of a text (FNV-1a), so a changed entry gets a new item key. */
function hashOf(text: string): string {
	let hash = 0x811c9dc5;

	for (let i = 0; i < text.length; i++) {
		hash ^= text.charCodeAt(i);
		hash = Math.imul(hash, 0x01000193);
	}

	return (hash >>> 0).toString(16);
}
