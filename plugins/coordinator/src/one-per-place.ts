// A place has one coordinator. A Private one counts only for the people who can open it: nobody else learns of it.
import {
	ArchivedList,
	allow,
	callerKeyOf,
	constant,
	deny,
	type FacetHost,
	forbidden,
	invalid,
	type PersonId,
	type PiRoamPrincipal,
	type SessionId,
	sessionOf,
	type WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { ServerRuntime, Things } from "@earendil-works/pi-roam/v1/server";
import { PlaceCoordinator } from "../contract.ts";
import { coordinatorPlugin } from "../plugin.ts";
import { desksBelow, Roster } from "./roster.ts";
import { placed, type ServerCtx } from "./standing.ts";

/** Refuses a coordinator in `session` when `person` can open one that is already beside it. */
export async function needNone(session: SessionId, person: PersonId, ctx: ServerCtx): Promise<void> {
	const place = (await placed(session, ctx))?.parent;

	if (place === undefined || place === null) {
		throw invalid("args", "This session is archived.");
	}

	const things = await ctx.get(Things, {});
	const callerKey = callerKeyOf({ kind: "person", person });

	for (const { session: other } of await desksBelow(place, ctx)) {
		const at = await placed(other, ctx);

		if (
			at?.parent === place &&
			(await things.answerOf({ workspace: other, thing: other, callerKey }, ctx)) !== null
		) {
			throw invalid("args", `A place has one coordinator, and there is "${at.name}" already.`);
		}
	}
}

/** Tells a page which of a place's archived sessions was its coordinator. */
export function serveOnePerPlace(host: FacetHost<PiRoamPrincipal>): void {
	host.serve(
		PlaceCoordinator,
		({ place }, _principal, _admitted, self) => {
			const runtime = self.registry(ServerRuntime);

			return {
				archived: async (_args, given) => {
					const rows = await archivedIn(place, given);

					return runtime.value.host.root(async (ctx) => {
						const roster = await ctx.get(Roster, {});

						for (const row of rows) {
							const { items } = await roster.all.of.page({ session: row.session }, 1, ctx);

							if (items.length > 0) {
								return row;
							}
						}

						return null;
					}, given);
				},
			};
		},
		{
			admit: (_params, principal) =>
				constant(principal.kind === "person" ? allow({}) : deny("only a person's page asks this")),
		},
	);
}

/** The archived sessions right in `place` that the caller may see, the newest first. */
async function archivedIn(place: WorkspaceId, ctx: ServerCtx) {
	if (ctx.principal?.kind !== "person") {
		throw forbidden("Only a person's page asks this.");
	}

	const shelf = await ctx.get(ArchivedList, { workspace: place, screen: coordinatorPlugin.id("one-per-place") });
	const list = await shelf.list.watch(ctx);
	list.start(async () => Promise.resolve());

	try {
		while (list.value.moreAfter) {
			await shelf.more(ctx);
		}

		return list.value.rows.flatMap(({ workspace, name, parent, archivedAt }) =>
			parent === place ? [{ session: sessionOf(workspace), name, archivedAt }] : [],
		);
	} finally {
		await list.stop();
	}
}
