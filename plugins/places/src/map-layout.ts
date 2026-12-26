const PAD = 16;
const ROW_GAP = 22;
const FRAME = { side: 14, head: 40, foot: 14 } as const;
const SWEEPS = 6;

export const NODE = { width: 144, height: 40 } as const;

interface Point {
	readonly x: number;
	readonly y: number;
}

interface Box extends Point {
	readonly width: number;
	readonly height: number;
}

interface Edge {
	readonly from: string;
	readonly to: string;
	/** Points both ways. */
	readonly both?: boolean;
}

/** An arrow's tip; `back` when it points left. */
export interface Head extends Point {
	readonly back: boolean;
}

export interface MapLayout<E extends Edge> {
	readonly width: number;
	readonly height: number;
	readonly nodeWidth: number;
	readonly nodeHeight: number;
	readonly nodes: ReadonlyMap<string, Point>;
	readonly frames: readonly (Box & { readonly id: string })[];
	readonly edges: readonly {
		readonly edge: E;
		readonly path: string;
		readonly heads: readonly Head[];
		readonly middle: Point;
	}[];
}

interface Shape {
	readonly width: number;
	readonly height: number;
	/** Between two columns. */
	readonly gap: number;
}

/**
 * Places `ids` in columns, each right of those that point to it, and routes a line that skips columns through a free
 * slot in each, so none runs behind a box. What `frameOf` puts in the same frame stays together in its column.
 */
export function layoutMap<E extends Edge>(
	ids: readonly string[],
	edges: readonly E[],
	frameOf: (id: string) => string | undefined = () => undefined,
): MapLayout<E> {
	const column = columnsOf(ids, edges);
	const columns: string[][] = [];

	for (const id of ids) {
		put(columns, column.get(id) ?? 0, id);
	}

	return arrange(columns, edges, frameOf, { ...NODE, gap: 28 }, false);
}

/** Groups side by side, each laid out as `layoutMap` does and inside one frame when `framed`. */
export function layoutGroups<E extends Edge>(
	groups: readonly { readonly id: string; readonly framed: boolean; readonly ids: readonly string[] }[],
	edges: readonly E[],
	shape: Shape,
): MapLayout<E> {
	const groupOf = new Map(groups.flatMap((g) => g.ids.map((id) => [id, g] as const)));

	const between = edges
		.map(({ from, to }) => ({ from: groupOf.get(from)?.id ?? "", to: groupOf.get(to)?.id ?? "" }))
		.filter(({ from, to }) => from !== to);

	const order = columnsOf(
		groups.map((g) => g.id),
		between,
	);

	const columns = groups
		.toSorted((a, b) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0))
		.flatMap(({ ids }) => {
			const column = columnsOf(
				ids,
				edges.filter((e) => ids.includes(e.from) && ids.includes(e.to)),
			);

			const own: string[][] = [];

			for (const id of ids) {
				put(own, column.get(id) ?? 0, id);
			}

			return own;
		});

	const frameOf = (id: string): string | undefined => {
		const group = groupOf.get(id);

		return group?.framed === true ? group.id : undefined;
	};

	return arrange(columns, edges, frameOf, shape, true);
}

function put(columns: string[][], at: number, id: string): void {
	columns[at] = [...(columns[at] ?? []), id];
}

/** `spanning`: a frame spans columns, from the map's top to its bottom, instead of one in each. */
function arrange<E extends Edge>(
	columns: string[][],
	edges: readonly E[],
	frameOf: (id: string) => string | undefined,
	shape: Shape,
	spanning: boolean,
): MapLayout<E> {
	const at = new Map(columns.flatMap((ids, x) => ids.map((id) => [id, x] as const)));

	const routes = edges.map((edge, i) => {
		const back = (at.get(edge.from) ?? 0) > (at.get(edge.to) ?? 0);
		const [first, last] = back ? [edge.to, edge.from] : [edge.from, edge.to];
		const slots: string[] = [];

		for (let x = (at.get(first) ?? 0) + 1; x < (at.get(last) ?? 0); x++) {
			const slot = `slot ${String(i)} ${String(x)}`;
			put(columns, x, slot);
			slots.push(slot);
		}

		return { edge, back, stops: [first, ...slots, last] };
	});

	orderColumns(columns, routes, spanning ? () => undefined : frameOf);

	const framed = columns.map((ids) => ids.map(frameOf).find((frame) => frame !== undefined));
	const anyFramed = framed.some((frame) => frame !== undefined);
	const xs: number[] = [];

	for (const [i, frame] of framed.entries()) {
		const before = framed[i - 1];
		const same = spanning && frame === before;
		const sides = same ? 0 : (frame === undefined ? 0 : FRAME.side) + (before === undefined ? 0 : FRAME.side);
		xs.push(i === 0 ? PAD + sides : (xs[i - 1] ?? 0) + shape.width + shape.gap + sides);
	}

	const stacks = columns.map((ids) => stack(ids, spanning ? () => undefined : frameOf, shape.height));
	const tallest = Math.max(shape.height, ...stacks.map((s) => s.height));
	const head = spanning && anyFramed ? FRAME.head : 0;
	const foot = spanning && anyFramed ? FRAME.foot : 0;
	const points = new Map<string, Point>();

	columns.forEach((ids, x) => {
		const { tops, height } = stacks[x] ?? { tops: [], height: 0 };

		ids.forEach((id, i) => {
			points.set(id, { x: xs[x] ?? 0, y: PAD + head + (tallest - height) / 2 + (tops[i] ?? 0) });
		});
	});

	const mapHeight = PAD * 2 + head + tallest + foot;

	const keyOf = (id: string, x: number): string | undefined => {
		const frame = frameOf(id);

		return frame === undefined || spanning ? frame : `${String(x)} ${frame}`;
	};

	const members = Map.groupBy(
		columns.flatMap((ids, x) => ids.map((id) => ({ id, key: keyOf(id, x) }))),
		({ key }) => key,
	);

	return {
		width: (xs.at(-1) ?? PAD) + shape.width + (framed.at(-1) === undefined ? 0 : FRAME.side) + PAD,
		height: mapHeight,
		nodeWidth: shape.width,
		nodeHeight: shape.height,
		nodes: new Map(columns.flatMap((ids) => ids.flatMap((id) => (at.has(id) ? [[id, pointOf(points, id)]] : [])))),
		frames: [...members].flatMap(([key, ids]) => {
			const frame = frameOf(ids[0]?.id ?? "");

			if (key === undefined || frame === undefined) {
				return [];
			}

			const inside = ids.map(({ id }) => pointOf(points, id));
			const x = Math.min(...inside.map((p) => p.x)) - FRAME.side;
			const y = spanning ? PAD : Math.min(...inside.map((p) => p.y)) - FRAME.head;
			const right = Math.max(...inside.map((p) => p.x)) + shape.width + FRAME.side;
			const bottom = spanning ? mapHeight - PAD : Math.max(...inside.map((p) => p.y)) + shape.height + FRAME.foot;

			return [{ id: frame, x, y, width: right - x, height: bottom - y }];
		}),
		edges: routes.map(({ edge, back, stops }) => {
			const [first, second] = stops.map((stop) => pointOf(points, stop));
			const start = first ?? { x: 0, y: 0 };
			const next = second ?? start;
			const end = pointOf(points, stops.at(-1) ?? "");
			const beside = end.x === start.x;
			const middleOf = (p: Point): number => p.y + shape.height / 2;
			const right: Head = { x: end.x + (beside ? shape.width : 0), y: middleOf(end), back: beside };
			const left: Head = { x: start.x + shape.width, y: middleOf(start), back: true };

			return {
				edge,
				path: beside
					? pathBeside(start, end, shape)
					: pathThrough(
							stops.map((stop) => pointOf(points, stop)),
							shape,
						),
				heads: edge.both === true ? [left, right] : [back ? left : right],
				middle: {
					x: beside ? start.x + shape.width + shape.gap / 2 : (start.x + shape.width + next.x) / 2,
					y: (middleOf(start) + middleOf(next)) / 2,
				},
			};
		}),
	};
}

function pointOf(points: ReadonlyMap<string, Point>, id: string): Point {
	return points.get(id) ?? { x: PAD, y: PAD };
}

/** The tops of `ids` one below the other, with room for the head and foot of each frame. */
function stack(
	ids: readonly string[],
	frameOf: (id: string) => string | undefined,
	nodeHeight: number,
): { readonly tops: readonly number[]; readonly height: number } {
	const tops: number[] = [];
	let y = 0;

	ids.forEach((id, i) => {
		const frame = frameOf(id);
		const before = ids[i - 1];
		const starts = frame !== undefined && (before === undefined || frameOf(before) !== frame);
		y += (i === 0 ? 0 : ROW_GAP) + (starts ? FRAME.head : 0);
		tops.push(y);
		y += nodeHeight;
		const after = ids[i + 1];
		y += frame !== undefined && (after === undefined || frameOf(after) !== frame) ? FRAME.foot : 0;
	});

	return { tops, height: y };
}

/** Each id's column: one past the furthest pointing to it; an edge closing a loop doesn't count. */
function columnsOf(ids: readonly string[], edges: readonly Edge[]): ReadonlyMap<string, number> {
	const column = new Map<string, number>();
	const open = new Set<string>();

	const visit = (id: string): number => {
		const known = column.get(id);

		if (known !== undefined) {
			return known;
		}

		open.add(id);

		const before = edges.filter((e) => e.to === id && !open.has(e.from)).map((e) => visit(e.from) + 1);

		open.delete(id);
		const at = Math.max(0, ...before);
		column.set(id, at);

		return at;
	};

	ids.forEach(visit);

	return column;
}

/** Sorts each column by the average place of what its items connect to, a few sweeps each way, so fewer lines cross. */
function orderColumns(
	columns: string[][],
	routes: readonly { readonly stops: readonly string[] }[],
	frameOf: (id: string) => string | undefined,
): void {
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

	for (let sweep = 0; sweep < SWEEPS; sweep++) {
		const place = new Map(columns.flatMap((ids) => ids.map((id, i) => [id, i - ids.length / 2] as const)));

		for (const ids of sweep % 2 === 0 ? columns : columns.toReversed()) {
			const weight = new Map(
				ids.map((id) => {
					const beside = near.get(id) ?? [];
					const sum = beside.reduce((total, other) => total + (place.get(other) ?? 0), 0);

					return [id, beside.length === 0 ? (place.get(id) ?? 0) : sum / beside.length];
				}),
			);

			const weightOf = (id: string): number => weight.get(id) ?? 0;

			const mean = (some: readonly string[]): number =>
				some.reduce((sum, id) => sum + weightOf(id), 0) / some.length;

			const together = [...Map.groupBy(ids, (id) => frameOf(id) ?? `alone ${id}`).values()]
				.map((some) => some.toSorted((a, b) => weightOf(a) - weightOf(b)))
				.toSorted((a, b) => mean(a) - mean(b));

			ids.splice(0, ids.length, ...together.flat());

			ids.forEach((id, i) => {
				place.set(id, i - ids.length / 2);
			});
		}
	}
}

/** A line from the first stop's right side to the last one's left, level across the slots between. */
function pathThrough(stops: readonly Point[], { width, height }: Shape): string {
	const middle = height / 2;

	return stops
		.map(({ x, y }, i) => {
			const at = y + middle;

			if (i === 0) {
				return `M${String(x + width)} ${String(at)}`;
			}

			const before = stops[i - 1] ?? { x, y };
			const start = before.x + width;
			const bend = Math.max(18, Math.abs(x - start) / 2);
			const curve = `C${String(start + bend)} ${String(before.y + middle)} ${String(x - bend)} ${String(at)} ${String(x)} ${String(at)}`;

			return i === stops.length - 1 ? curve : `${curve}H${String(x + width)}`;
		})
		.join("");
}

/** A line between two boxes of one column, around their right side. */
function pathBeside(from: Point, to: Point, { width, height, gap }: Shape): string {
	const x = from.x + width;
	const out = String(x + gap);
	const [start, end] = [from.y + height / 2, to.y + height / 2].map(String);

	return `M${String(x)} ${start ?? ""}C${out} ${start ?? ""} ${out} ${end ?? ""} ${String(x)} ${end ?? ""}`;
}
