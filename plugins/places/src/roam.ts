// What the server reads of Roam's own items and places: a place's live name and parent as the caller sees it, the
// thing of a kind living at a place, its Instructions text, and a model choice from a model's id. Server code only.
import {
	type AnyKind,
	type Ctx,
	type Host,
	type PiRoamPrincipal,
	type Reference,
	type Source,
	ThingsList,
	until,
	Workspace,
	type WorkspaceId,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import type { ModelChoice } from "@earendil-works/pi-roam/v1/harness";
import { InstructionsKind } from "@earendil-works/pi-roam/v1/prompt";
import { SessionModels } from "@earendil-works/pi-roam/v1/providers";
import { placesPlugin } from "../plugin.ts";
import { readInstructions } from "./machine.ts";
import type { WantedModel } from "./place-file.ts";

/** A place as the caller sees it now: its name, parent and whether it is Private. */
interface LivePlace {
	readonly name: string;
	readonly parent: string;
	readonly private: boolean;
}

/** `workspace`'s live name and parent, `undefined` when the caller isn't present there (Private, gone). */
export async function livePlace(workspace: string, ctx: Ctx<PiRoamPrincipal>): Promise<LivePlace | undefined> {
	try {
		const held = await ctx.get(Workspace, { workspace: workspace as WorkspaceId });
		const info = held.info.value;

		return info.present ? { name: info.name, parent: info.parent ?? "", private: info.private } : undefined;
	} catch {
		return undefined;
	}
}

/** The thing of `Kind` living at `workspace` itself (not one coming down from above), opened there. */
export async function thingAt<K extends AnyKind>(
	Kind: K,
	workspace: WorkspaceId,
	ctx: Ctx<PiRoamPrincipal>,
): Promise<Reference<K["contract"]> | undefined> {
	const things = await ctx.get(ThingsList, { workspace, kind: Kind.name, from: "" });
	// The list is sent only while followed: one look, then let go.
	const listed = await things.list.watch(ctx);
	const here = listed.value.rows.findLast((row) => row.from === null || row.from === workspace);
	await listed.stop();

	if (here === undefined) {
		return undefined;
	}

	return (await ctx.get(Kind.contract, { workspace, thing: here.thing })) as Reference<K["contract"]>;
}

/** What a place tells its sessions: its config folder's `instructions.md`, else its Instructions item, if the caller may read it. */
export async function instructionsAt(
	{ workspace, configFolder }: { readonly workspace: string; readonly configFolder: string },
	ctx: Ctx<PiRoamPrincipal>,
): Promise<string> {
	try {
		if (configFolder !== "") {
			return await readInstructions(configFolder);
		}

		const ref = await thingAt(InstructionsKind, workspace as WorkspaceId, ctx);
		const read = ref === undefined ? undefined : withTicks(ref, "read");

		return read?.text.value ?? "";
	} catch {
		return "";
	}
}

/** The server's host, kept by the server facet: what only the server may read (the model list) is read as it. */
export const server: { host: Pick<Host<PiRoamPrincipal>, "root"> | undefined } = { host: undefined };

/**
 * The model choice for `wanted`: the first model provider new sessions at `workspace` may use that offers it. Read as the
 * server: Roam gives the model list only to the server and a session's own worker, and an update runs as its caller.
 */
export async function modelChoice(
	wanted: WantedModel,
	workspace: WorkspaceId,
	ctx: Ctx<PiRoamPrincipal>,
): Promise<ModelChoice> {
	const { host } = server;

	return host === undefined
		? findModel(wanted, workspace, ctx)
		: host.root(async (root) => findModel(wanted, workspace, root), ctx);
}

/** The model of a new session at `workspace` whose session defaults name none, as Roam's own message box picks it. */
export async function firstModel(workspace: WorkspaceId, root: Ctx<PiRoamPrincipal>): Promise<ModelChoice | undefined> {
	const row = (await modelsAt(workspace, "", root)).findLast(({ models }) => models.length > 0);
	const [first] = row?.models ?? [];

	return row === undefined || first === undefined
		? undefined
		: { provider: row.provider, model: first.model, thinking: "medium" };
}

async function modelsAt(workspace: WorkspaceId, query: string, ctx: Ctx<PiRoamPrincipal>) {
	const list = await ctx.get(SessionModels, { workspace, agents: "new" });
	await until(list.complete, (complete) => complete, ctx);
	const lister = list.list;

	if (lister === undefined) {
		throw new Error("the model list isn't readable here");
	}

	return lister({ query }, ctx);
}

async function findModel(wanted: WantedModel, workspace: WorkspaceId, ctx: Ctx<PiRoamPrincipal>): Promise<ModelChoice> {
	const rows = await modelsAt(workspace, wanted.model, ctx);

	const offering = rows.find(
		(row) =>
			(wanted.provider === undefined || row.name === wanted.provider || row.providerName === wanted.provider) &&
			row.models.some((m) => m.model === wanted.model),
	);

	if (offering === undefined) {
		const from = wanted.provider === undefined ? "" : ` from ${wanted.provider}`;

		throw new Error(`no model provider here offers ${wanted.model}${from}`);
	}

	return { provider: offering.provider, model: wanted.model as ModelChoice["model"], thinking: wanted.thinking };
}

/** Who makes what the caller asks for: the person, a session's agents, else this plugin. */
export function makerOf(ctx: Ctx<PiRoamPrincipal>): Source {
	const { principal } = ctx;

	if (principal?.kind === "person") {
		return { kind: "person", person: principal.person };
	}

	if (principal?.kind === "worker") {
		return { kind: "agent", session: principal.session };
	}

	return { kind: "plugin", plugin: placesPlugin.name };
}
