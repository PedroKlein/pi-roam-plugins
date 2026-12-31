// Which sessions are coordinators, also archived ones: Roam says nothing of what an archived session holds.
import {
	contribute,
	eq,
	type FacetHost,
	method,
	obj,
	PI_WORKSPACE,
	type PiRoamPrincipal,
	queries,
	query,
	SelectionList,
	SessionId,
	sessionOf,
	type WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { DeskId, Desks } from "../contract.ts";
import { coordinatorPlugin } from "../plugin.ts";
import type { ServerCtx } from "./standing.ts";
import { Store } from "./store.ts";

const KEPT = 1000;

const columns = { desk: DeskId, session: SessionId };
const Row = obj(columns);

const Coordinators = coordinatorPlugin.table("coordinators", { version: 1, columns, key: ["desk"] });

export const Roster = coordinatorPlugin.local("roster", {
	version: 1,
	params: {},
	members: {
		all: queries(Row, { every: obj({}), of: obj({ session: SessionId }) }),
		put: method(Row),
		forget: method(obj({ desk: DeskId })),
	},
});

/** Serves the roster, with the coordinators made before there was one. */
export function serveRoster(host: FacetHost<PiRoamPrincipal>): void {
	host.serve(Roster, (_params, self) => {
		const rows = self.table(Coordinators);

		return {
			all: self.queries(
				rows,
				{ map: (row) => ({ ...row }), reads: ["desk", "session"] },
				{
					every: (_args: object) => query(Coordinators),
					of: ({ session }: { session: SessionId }) =>
						query(Coordinators).where((row) => eq(row.session, session)),
				},
			),
			put: async (row, ctx) =>
				self.tx((tx) => {
					tx.put(rows, row);

					return null;
				}, ctx),
			forget: async (key, ctx) =>
				self.tx((tx) => {
					tx.delete(rows, key);

					return null;
				}, ctx),
		};
	});

	contribute(host, coordinatorPlugin.id("roster-start"), (self) => {
		self.onLive(async (ctx) => {
			const roster = await ctx.get(Roster, {});
			const threads = await (await ctx.get(Store, {})).threads.all.page({}, KEPT, ctx);
			const archived = threads.items.map(({ desk, coordinator }) => ({ desk, session: coordinator }));

			for (const row of [...archived, ...(await desksBelow(PI_WORKSPACE, ctx))]) {
				await roster.put(row, ctx);
			}
		});
	});
}

/** The coordinators anywhere below `workspace`, the oldest first. */
export async function desksBelow(
	workspace: WorkspaceId,
	ctx: ServerCtx,
): Promise<readonly { readonly desk: DeskId; readonly session: SessionId }[]> {
	const desks = await ctx.get(SelectionList, {
		screen: `${coordinatorPlugin.id("desks")}:${crypto.randomUUID()}`,
		selection: Desks.name,
		workspace,
	});

	const list = await desks.list.watch(ctx);
	list.start(async () => Promise.resolve());

	try {
		while (list.value.moreAfter) {
			await desks.more(ctx);
		}

		return list.value.rows.map(({ row, parent }) => ({ desk: row as DeskId, session: sessionOf(parent) }));
	} finally {
		await list.stop();
	}
}
