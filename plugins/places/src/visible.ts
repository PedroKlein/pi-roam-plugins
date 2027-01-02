// The places a caller may see, with their names and parents as they are now: the store keeps those they were made with.
import type { Ctx, PiRoamPrincipal, Reference, Static } from "@earendil-works/pi-roam/v1";
import { livePlace, server } from "./roam.ts";
import type { PlaceRow, PlacesStore } from "./store.ts";

type Row = Static<typeof PlaceRow>;

/**
 * Every place the caller may see: where a person is present; for a session's agents, who are present only in their
 * session, every place outside a Private one and every place their session sits in.
 */
export async function visibleRows(store: Reference<typeof PlacesStore>, ctx: Ctx<PiRoamPrincipal>): Promise<Row[]> {
	const rows = await store.all({}, ctx);
	const { principal } = ctx;

	return principal?.kind === "worker" && server.host !== undefined
		? server.host.root(async (root) => agentRows(rows, principal.session, root), ctx)
		: presentRows(rows, ctx);
}

/** The places the caller is present in. */
export async function presentRows(rows: readonly Row[], ctx: Ctx<PiRoamPrincipal>): Promise<Row[]> {
	const live = await Promise.all(rows.map(async (row) => livePlace(row.workspace, ctx)));

	return rows.flatMap((row, i) => {
		const now = live[i];

		return now === undefined ? [] : [{ ...row, name: now.name, parent: now.parent }];
	});
}

/** The places a session's agents may see (read as the server): those outside any Private one, and those above them. */
async function agentRows(rows: readonly Row[], session: string, root: Ctx<PiRoamPrincipal>): Promise<Row[]> {
	const read = new Map<string, ReturnType<typeof livePlace>>();

	const live = async (workspace: string) => {
		const now = read.get(workspace) ?? livePlace(workspace, root);
		read.set(workspace, now);

		return now;
	};

	const above = new Set<string>();

	for (let at = (await live(session))?.parent ?? ""; at !== ""; at = (await live(at))?.parent ?? "") {
		above.add(at);
	}

	const open = async (workspace: string): Promise<boolean> => {
		if (workspace === "") {
			return true;
		}

		const now = await live(workspace);

		return now !== undefined && !now.private && open(now.parent);
	};

	const seen = rows.map(async (row) => {
		const now = await live(row.workspace);

		return now === undefined || !(above.has(row.workspace) || (await open(row.workspace)))
			? []
			: [{ ...row, name: now.name, parent: now.parent }];
	});

	return (await Promise.all(seen)).flat();
}
