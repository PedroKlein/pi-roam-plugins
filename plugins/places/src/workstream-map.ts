// What the map of workstreams below a place draws. Pure.
import { type Join, linkCount, type PlaceNode } from "./joins.ts";
import { layoutGroups, type MapLayout } from "./map-layout.ts";

const BOX = { width: 172, height: 56, gap: 44 } as const;

/** The line between two workstreams: how many connections it stands for, dashed when only a reference joins them. */
interface Pair {
	readonly from: string;
	readonly to: string;
	readonly both: boolean;
	readonly dashed: boolean;
	readonly count?: number;
}

export interface WorkstreamMap {
	/** One layout for each set of workstreams that connect. */
	readonly layouts: readonly MapLayout<Pair>[];
	readonly shown: readonly string[];
	readonly alone: readonly PlaceNode[];
}

/**
 * The workstreams in `workspace` (itself too, if it is one) and any other that connects with them. A workstream that
 * holds others is a frame around them, with a box for its own repos.
 */
export function workstreamMap(workspace: string, places: readonly PlaceNode[], joins: readonly Join[]): WorkstreamMap {
	const byId = new Map(places.map((p) => [p.workspace, p]));
	const inside = places.filter((p) => p.kind === "workstream" && above(p.workspace, byId).includes(workspace));
	const insideIds = new Set(inside.map((p) => p.workspace));
	const touching = joins.filter((j) => insideIds.has(j.from) || insideIds.has(j.to));
	const joined = new Set(touching.flatMap((j) => [j.from, j.to]));

	const members = places.filter((p) => insideIds.has(p.workspace) || joined.has(p.workspace));
	const memberIds = new Set(members.map((p) => p.workspace));

	const groupOf = (id: string): string =>
		above(id, byId)
			.filter((at) => memberIds.has(at))
			.at(-1) ?? id;

	const groups = [...Map.groupBy(members, (p) => groupOf(p.workspace))].map(([id, all]) => ({
		id,
		framed: all.length > 1,
		ids: all
			.filter((p) => all.length === 1 || p.workspace !== id || p.repos.length > 0 || joined.has(id))
			.map((p) => p.workspace),
	}));

	const pairs = pairsOf(touching);
	const sets = connectedSets(groups, pairs);

	return {
		layouts: sets.map((set) => {
			const ids = new Set(set.flatMap((g) => g.ids));

			return layoutGroups(
				set,
				pairs.filter((p) => ids.has(p.from)),
				BOX,
			);
		}),
		shown: sets.flat().flatMap((g) => g.ids),
		alone: inside.filter((p) => !sets.flat().some((g) => g.id === groupOf(p.workspace))),
	};
}

/** `id` and the places it sits in, innermost first. */
function above(id: string, byId: ReadonlyMap<string, PlaceNode>): readonly string[] {
	const path: string[] = [];

	for (let at: string | undefined = id; at !== undefined && byId.has(at) && !path.includes(at); ) {
		path.push(at);
		at = byId.get(at)?.parent;
	}

	return path;
}

function pairsOf(joins: readonly Join[]): readonly Pair[] {
	const byPair = Map.groupBy(joins, ({ from, to }) => [from, to].toSorted((a, b) => a.localeCompare(b)).join(" "));

	return [...byPair.values()].flatMap((between) => {
		const [first] = between;

		if (first === undefined) {
			return [];
		}

		const dashed = between.every((j) => j.connections.length === 0);
		const { from, to } = first;

		return [{ from, to, both: between.length > 1, dashed, ...(dashed ? {} : { count: linkCount(between) }) }];
	});
}

/** The groups that some line reaches, those that connect together. */
function connectedSets<G extends { readonly ids: readonly string[] }>(
	groups: readonly G[],
	pairs: readonly Pair[],
): readonly (readonly G[])[] {
	const touches = (g: G, p: Pair): boolean => g.ids.includes(p.from) || g.ids.includes(p.to);
	const left = new Set(groups.filter((g) => pairs.some((p) => touches(g, p))));
	const sets: G[][] = [];

	for (const start of left) {
		const set = [start];
		left.delete(start);

		for (const group of set) {
			const reached = pairs.filter((p) => touches(group, p));

			for (const other of left) {
				if (reached.some((p) => touches(other, p))) {
					left.delete(other);
					set.push(other);
				}
			}
		}

		sets.push(set);
	}

	return sets;
}
