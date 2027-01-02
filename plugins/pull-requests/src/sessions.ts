// The sessions behind the pull requests: where they work, whether they do, and what the server asks of them.
import {
	type Ctx,
	idOf,
	isChordError,
	PI_WORKSPACE,
	type PiRoamPrincipal,
	RolePlaces,
	type SessionId,
	sessionOf,
	ThingsList,
	until,
	Workspace,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import { ThisDevice } from "@earendil-works/pi-roam/v1/environments";
import { type ServerRuntime, Things } from "@earendil-works/pi-roam/v1/server";
import { AgentKind, SessionControl, type SessionSummary, SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import { pullRequestsPlugin } from "../plugin.ts";

export type ServerCtx = Ctx<PiRoamPrincipal>;

/** The last used are the ones whose branches are looked at. */
const LOOKED_AT = 60;

/** The name of a session; `undefined` once it is archived or gone. */
export async function nameOf(session: SessionId, ctx: ServerCtx): Promise<string | undefined> {
	try {
		return (await ctx.get(Workspace, { workspace: session })).info.value.name;
	} catch (error) {
		if (isChordError(error, "forbidden")) {
			return undefined;
		}

		throw error;
	}
}

export async function isBusy(session: SessionId, ctx: ServerCtx): Promise<boolean> {
	const [facts] = await (await ctx.get(Things, {})).factsOf({ rows: [session] }, ctx);
	const summary = (facts?.summary ?? null) as SessionSummary | null;

	return summary !== null && (summary.run === "busy" || summary.busy > 0);
}

/** The folder a session works in, if it is one on This device. */
export async function folderOf(session: SessionId, ctx: ServerCtx): Promise<string | undefined> {
	const [agents, devices] = await Promise.all(
		[AgentKind.name, ThisDevice.name].map(async (kind) => {
			const { list } = await ctx.get(ThingsList, { workspace: session, kind, from: "" });

			return (await until(list, ({ rows }) => rows.length > 0, ctx)).rows;
		}),
	);

	const row = agents?.find(({ from }) => from === null);
	const thing = row === undefined ? undefined : idOf(AgentKind, row);

	if (thing === undefined) {
		return undefined;
	}

	const at = (await ctx.get(AgentKind.contract, { workspace: session, thing })).location.value;

	return devices?.some((device) => device.thing === at?.machine) === true ? at?.folder : undefined;
}

/** The sessions of Pi's owner that aren't archived, the last used first. */
export async function openSessions(runtime: ServerRuntime, ctx: ServerCtx): Promise<readonly SessionId[]> {
	const person = await (await ctx.get(Things, {})).owner({}, ctx);

	return runtime.host.root(
		async (as) => {
			const which = { kind: SessionWorkspace.name, containers: false, makes: "", activity: true };
			const { list } = await as.get(RolePlaces, { under: PI_WORKSPACE, ...which });
			const { rows } = await until(list, () => true, as);

			return rows
				.toSorted((a, b) => (b.activity?.touchedAt ?? 0) - (a.activity?.touchedAt ?? 0))
				.slice(0, LOOKED_AT)
				.map(({ workspace }) => sessionOf(workspace));
		},
		ctx,
		{ principal: { kind: "person", person, name: "" } },
	);
}

/** Writes to the agent of `session`. Said again with the same `id`, it is heard once. */
export async function tell(session: SessionId, text: string, id: string, ctx: ServerCtx): Promise<void> {
	await (await ctx.get(SessionControl, { session })).send(
		{
			text,
			author: { kind: "plugin", plugin: pullRequestsPlugin.name, name: "Pull requests" },
			requestId: id,
			whenBusy: "followUp",
		},
		ctx,
	);
}

export async function archive(session: SessionId, ctx: ServerCtx): Promise<void> {
	const { parent } = (await ctx.get(Workspace, { workspace: session })).info.value;
	const place = parent === null ? undefined : withTicks(await ctx.get(Workspace, { workspace: parent }), "move");

	if (place === undefined) {
		throw new Error("That session can't be archived.");
	}

	await place.archiveWorkspace({ workspace: session, archived: true }, ctx);
}
