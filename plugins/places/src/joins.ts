// How workstreams connect: a connection between two repos joins the workstreams they belong to, and a reference joins
// a workstream with the one it names. Pure.
import type { Static } from "@earendil-works/pi-roam/v1";
import type { PlaceNode as PlaceNodeSchema } from "../contract.ts";
import type { Connection } from "./connections.ts";

export type PlaceNode = Static<typeof PlaceNodeSchema>;

/** What leads from one workstream to another: connections of their repos, and the reason when it references it. */
export interface Join {
	readonly from: string;
	readonly to: string;
	readonly connections: readonly Connection[];
	readonly reason: string | undefined;
}

/** Every pair of workstreams that connect, one join each way. */
export function joinsOf(places: readonly PlaceNode[]): readonly Join[] {
	const workstreams = places.filter((p) => p.kind === "workstream");
	const known = new Set(workstreams.map((w) => w.workspace));

	const owners = Map.groupBy(
		workstreams.flatMap((w) => w.repos.map((repo) => ({ repo, workspace: w.workspace }))),
		({ repo }) => repo,
	);

	const joins = new Map<string, { from: string; to: string; connections: Connection[]; reason: string | undefined }>();

	const joinOf = (from: string, to: string) => {
		const key = `${from} ${to}`;
		const join = joins.get(key) ?? { from, to, connections: [], reason: undefined };
		joins.set(key, join);

		return join;
	};

	for (const connection of distinct(workstreams.flatMap((w) => w.connections))) {
		const from = (owners.get(connection.from) ?? []).map((o) => o.workspace);
		const to = (owners.get(connection.to) ?? []).map((o) => o.workspace);

		// A workstream that has both repos has the connection to itself.
		for (const a of from.filter((w) => !to.includes(w))) {
			for (const b of to.filter((w) => !from.includes(w))) {
				joinOf(a, b).connections.push(connection);
			}
		}
	}

	for (const { workspace, workstreams: references } of workstreams) {
		for (const { workstream, reason } of references) {
			if (known.has(workstream) && workstream !== workspace) {
				joinOf(workspace, workstream).reason = reason;
			}
		}
	}

	return [...joins.values()];
}

/** The joins of `workspace` with each other workstream, those with the most connections first. */
export function joinsAt(
	workspace: string,
	joins: readonly Join[],
): readonly { readonly other: string; readonly joins: readonly Join[] }[] {
	const mine = joins.filter((j) => j.from === workspace || j.to === workspace);

	return [...Map.groupBy(mine, (j) => (j.from === workspace ? j.to : j.from))]
		.map(([other, between]) => ({ other, joins: between }))
		.toSorted((a, b) => linkCount(b.joins) - linkCount(a.joins));
}

/** How many repo connections `joins` hold; a reference made by hand isn't one. */
export function linkCount(joins: readonly Join[]): number {
	return joins.reduce((sum, { connections }) => sum + connections.length, 0);
}

/** The same connection recorded in two workstreams once, with a note if either has one. */
function distinct(connections: readonly Connection[]): readonly Connection[] {
	const byKey = new Map<string, Connection>();

	for (const connection of connections) {
		const key = `${connection.from} ${connection.kind} ${connection.to}`;

		if ((byKey.get(key)?.note ?? "") === "") {
			byKey.set(key, connection);
		}
	}

	return [...byKey.values()];
}
