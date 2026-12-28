// How the browser's picture lies in its box. On a wide screen the whole window fits the box. A phone would show a
// desktop page too small to read, so there it starts at a readable scale and two fingers move and zoom it.

export interface Size {
	readonly width: number;
	readonly height: number;
}

/** The picture's scale and its top left corner in the box. */
export interface Placed {
	readonly scale: number;
	readonly left: number;
	readonly top: number;
}

const READABLE_SCALE = 0.62;
const MAX_SCALE = 3;

/** The whole of `page` in `box`, as large as fits. */
export function contained(page: Size, box: Size): Placed {
	return within(page, box, { scale: fitScale(page, box), left: 0, top: 0 });
}

/** `page` in a phone's `box` before any finger moved it: its top left corner, filling the box and readable. */
export function readable(page: Size, box: Size): Placed {
	const fills = Math.max(box.width / page.width, box.height / page.height);

	return { scale: Math.min(1, Math.max(fills, READABLE_SCALE)), left: 0, top: 0 };
}

/** `placed` after two fingers whose middle went from `from` to `to`, `factor` as far apart as before. */
export function pinched(page: Size, box: Size, placed: Placed, from: Spot, to: Spot, factor: number): Placed {
	const scale = Math.min(MAX_SCALE, Math.max(fitScale(page, box), placed.scale * factor));
	const grown = scale / placed.scale;

	return within(page, box, {
		scale,
		left: to.x - (from.x - placed.left) * grown,
		top: to.y - (from.y - placed.top) * grown,
	});
}

/** A point in the box. */
export interface Spot {
	readonly x: number;
	readonly y: number;
}

function fitScale(page: Size, box: Size): number {
	return Math.min(box.width / page.width, box.height / page.height);
}

/** `placed` moved so that the picture leaves no gap it could fill, centred where it is smaller than the box. */
function within(page: Size, box: Size, { scale, left, top }: Placed): Placed {
	const kept = (start: number, length: number, room: number) =>
		length <= room ? (room - length) / 2 : Math.min(0, Math.max(room - length, start));

	return {
		scale,
		left: kept(left, page.width * scale, box.width),
		top: kept(top, page.height * scale, box.height),
	};
}
