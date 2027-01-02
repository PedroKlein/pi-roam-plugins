// How sessions stand, as the server sees them without starting their workers.
import {
	type Ctx,
	idOf,
	isChordError,
	type PiRoamPrincipal,
	type Reference,
	type SessionId,
	SessionRequests,
	ThingsList,
	until,
	type Watchable,
	Workspace,
	type WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { type ServerRuntime, Things } from "@earendil-works/pi-roam/v1/server";
import { AgentKind, type SessionSummary } from "@earendil-works/pi-roam/v1/sessions";
import type { ThreadRow } from "./store.ts";

export type ServerCtx = Ctx<PiRoamPrincipal>;

interface Pages<Row> {
	readonly list: Watchable<{ readonly rows: readonly Row[]; readonly moreAfter: boolean }>;
	readonly more: (ctx: ServerCtx) => Promise<unknown>;
}

/** How long work just given counts as under way before its session says so. */
const GIVEN_MS = 60_000;

/** Where a session or place is, its name and whether it is Private; `undefined` when it is archived or gone. */
export async function placed(
	workspace: WorkspaceId,
	ctx: ServerCtx,
): Promise<{ readonly name: string; readonly parent: WorkspaceId | null; readonly hidden: boolean } | undefined> {
	try {
		const { name, parent, ...info } = (await ctx.get(Workspace, { workspace })).info.value;

		return { name, parent, hidden: info.present && info.private };
	} catch (error) {
		if (isChordError(error, "forbidden")) {
			return undefined;
		}

		throw error;
	}
}

/** Every row of a list that comes in pages, as it is now. */
export async function wholeList<Row>(
	pages: Pages<Row>,
	ctx: ServerCtx,
	max = Number.POSITIVE_INFINITY,
): Promise<readonly Row[]> {
	const list = await pages.list.watch(ctx);
	list.start(async () => Promise.resolve());

	try {
		while (list.value.moreAfter && list.value.rows.length < max) {
			await pages.more(ctx);
		}

		return list.value.rows;
	} finally {
		await list.stop();
	}
}

/** The agent of `session`, as the server keeps it; `undefined` when there is none. */
export async function agentOf(
	session: SessionId,
	ctx: ServerCtx,
): Promise<Reference<typeof AgentKind.contract> | undefined> {
	const { list } = await ctx.get(ThingsList, { workspace: session, kind: AgentKind.name, from: "here" });
	const [row] = (await until(list, ({ rows }) => rows.length > 0, ctx)).rows;
	const thing = row === undefined ? undefined : idOf(AgentKind, row);

	return thing === undefined ? undefined : ctx.get(AgentKind.contract, { workspace: session, thing });
}

/** The summary of `session`; `null` before its first run. */
export async function summaryOf(session: SessionId, ctx: ServerCtx): Promise<SessionSummary | null> {
	const [facts] = await (await ctx.get(Things, {})).factsOf({ rows: [session] }, ctx);

	return (facts?.summary ?? null) as SessionSummary | null;
}

export const isBusy = (summary: SessionSummary | null): boolean =>
	summary !== null && (summary.run === "busy" || summary.busy > 0);

/** Whether a thread works now, or was just given work. */
export async function isWorking(row: ThreadRow, ctx: ServerCtx): Promise<boolean> {
	return row.givenAt > Date.now() - GIVEN_MS || isBusy(await summaryOf(row.session, ctx));
}

/** Whether a person has yet to answer something its agents asked. Only a session's own worker may list that. */
export async function isAsking(runtime: ServerRuntime, session: SessionId, given: ServerCtx): Promise<boolean> {
	return runtime.host.root(
		async (ctx) => {
			const { rows } = await (await ctx.get(SessionRequests, { session })).page({ closed: false, limit: 1 }, ctx);

			return rows.length > 0;
		},
		given,
		{ principal: { kind: "worker", session } },
	);
}
