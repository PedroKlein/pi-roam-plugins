import type { Connection } from "./connections.ts";

const COLUMN = 168;
const ROW = 62;
const PAD = 20;

export const NODE = { width: 148, height: 40 } as const;

interface Point {
	readonly x: number;
	readonly y: number;
}

export interface MapLayout {
	readonly width: number;
	readonly height: number;
	readonly nodes: ReadonlyMap<string, Point>;
	readonly edges: readonly { readonly connection: Connection; readonly path: string }[];
}

/**
 * Places `repos` in columns, each right of the repos that point to it, and routes a connection that skips columns
 * through a free slot in each, so no line runs behind a repo.
 */
export function layoutMap(repos: readonly string[], connections: readonly Connection[]): MapLayout {
	const column = columnsOf(repos, connections);
	const columns: string[][] = [];

	const put = (id: string, at: number): void => {
		columns[at] = [...(columns[at] ?? []), id];
	};

	for (const repo of repos) {
		put(repo, column.get(repo) ?? 0);
	}

	const routes = connections.map((connection, i) => {
		const from = column.get(connection.from) ?? 0;
		const to = column.get(connection.to) ?? 0;
		const slots: string[] = [];

		for (let at = from + 1; at < to; at++) {
			const slot = `slot ${String(i)} ${String(at)}`;
			put(slot, at);
			slots.push(slot);
		}

		return { connection, stops: [connection.from, ...slots, connection.to] };
	});

	orderColumns(columns, routes);

	const tallest = Math.max(1, ...columns.map((ids) => ids.length));
	const points = new Map<string, Point>();

	columns.forEach((ids, x) => {
		const top = PAD + ((tallest - ids.length) * ROW) / 2;

		ids.forEach((id, y) => {
			points.set(id, { x: PAD + x * COLUMN, y: top + y * ROW });
		});
	});

	return {
		width: PAD * 2 + (columns.length - 1) * COLUMN + NODE.width,
		height: PAD * 2 + (tallest - 1) * ROW + NODE.height,
		nodes: new Map(repos.map((repo) => [repo, points.get(repo) ?? { x: PAD, y: PAD }])),
		edges: routes.map(({ connection, stops }) => ({
			connection,
			path: pathThrough(stops.flatMap((stop) => points.get(stop) ?? [])),
		})),
	};
}

/** Each repo's column: one past the furthest repo pointing to it; a connection closing a loop doesn't count. */
function columnsOf(repos: readonly string[], connections: readonly Connection[]): ReadonlyMap<string, number> {
	const column = new Map<string, number>();
	const open = new Set<string>();

	const visit = (repo: string): number => {
		const known = column.get(repo);

		if (known !== undefined) {
			return known;
		}

		open.add(repo);

		const before = connections.filter((c) => c.to === repo && !open.has(c.from)).map((c) => visit(c.from) + 1);

		open.delete(repo);
		const at = Math.max(0, ...before);
		column.set(repo, at);

		return at;
	};

	repos.forEach(visit);

	return column;
}

/** Sorts each column by the average place of what its items connect to, a few sweeps each way, so fewer lines cross. */
function orderColumns(columns: string[][], routes: readonly { readonly stops: readonly string[] }[]): void {
	const near = new Map<string, string[]>();

	for (const { stops } of routes) {
		stops.forEach((stop, i) => {
			near.set(stop, [
				...(near.get(stop) ?? []),
				...stops.slice(Math.max(0, i - 1), i),
				...stops.slice(i + 1, i + 2),
			]);
		});
	}

	for (let sweep = 0; sweep < 6; sweep++) {
		const place = new Map(columns.flatMap((ids) => ids.map((id, i) => [id, i - ids.length / 2] as const)));

		for (const ids of sweep % 2 === 0 ? columns : columns.toReversed()) {
			const weight = new Map(
				ids.map((id) => {
					const beside = near.get(id) ?? [];
					const sum = beside.reduce((total, other) => total + (place.get(other) ?? 0), 0);

					return [id, beside.length === 0 ? (place.get(id) ?? 0) : sum / beside.length];
				}),
			);

			ids.sort((a, b) => (weight.get(a) ?? 0) - (weight.get(b) ?? 0));

			ids.forEach((id, i) => {
				place.set(id, i - ids.length / 2);
			});
		}
	}
}

/** A line from the first stop's right side to the last one's left, level across the slots between. */
function pathThrough(stops: readonly Point[]): string {
	const middle = NODE.height / 2;

	return stops
		.map(({ x, y }, i) => {
			const at = y + middle;

			if (i === 0) {
				return `M${String(x + NODE.width)} ${String(at)}`;
			}

			const before = stops[i - 1] ?? { x, y };
			const start = before.x + NODE.width;
			const bend = Math.max(18, Math.abs(x - start) / 2);
			const curve = `C${String(start + bend)} ${String(before.y + middle)} ${String(x - bend)} ${String(at)} ${String(x)} ${String(at)}`;

			return i === stops.length - 1 ? curve : `${curve}H${String(x + NODE.width)}`;
		})
		.join("");
}
