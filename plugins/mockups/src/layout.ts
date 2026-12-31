// Where everything on a page stands. Everyone's canvas has the same units, so a place on one is the same on all.
import type { Note, Screen } from "../contract.ts";

/** The width the distances are drawn for; wider screens get wider ones, up to a phone's. */
const DRAWN_FOR = 212;
const PHONE = 390;

const HEADING = 34;
const LABEL = 28;
const GAP = 40;
const NOTE_GAP = 8;
const NOTE_WIDTH = 200;
const BETWEEN = 38;
const PICK = 50;
const LINE = 21;
const LETTERS = 25;
const NOTE_FRAME = 60;

/** A place and size on the canvas. */
interface Rect {
	readonly x: number;
	readonly y: number;
	readonly w: number;
	readonly h: number;
}

/** A screen where it stands. */
export interface PlacedScreen extends Rect {
	readonly screen: Screen;
}

/** A row of screens under its heading, with its notes: those nobody moved in a column, the others where they were put. */
export interface PlacedSection {
	readonly title: string;
	/** Its corner, from which a moved note's place counts. */
	readonly x: number;
	readonly y: number;
	readonly w: number;
	readonly screens: readonly PlacedScreen[];
	readonly column: Rect;
	readonly notes: readonly Note[];
	readonly moved: readonly Note[];
	/** Whether each screen has a name of its own above it. */
	readonly isNamed: boolean;
}

/** A page laid out: `unit` is what the distances, texts and notes grow with. */
export interface Placed extends Rect {
	readonly unit: number;
	readonly sections: readonly PlacedSection[];
}

/**
 * Lays a page out for the side tab: `columns` wide, with each section's notes after its screens, and room for the
 * buttons below options. Its places are its own.
 */
export function stack(
	screens: readonly Screen[],
	notes: readonly Note[],
	sizeOf: (screen: Screen) => { readonly w: number; readonly h: number },
	columns: number,
): Placed {
	const titles = [...new Set([...screens, ...notes].map(({ section }) => section))];
	const unit = Math.min(PHONE, ...screens.map((screen) => sizeOf(screen).w)) / DRAWN_FOR;
	const wide = Math.max(0, ...screens.map((screen) => sizeOf(screen).w));
	const step = wide + (GAP / 2) * unit;
	const sections: PlacedSection[] = [];
	let y = 0;

	for (const title of titles) {
		const row = screens.filter(({ section }) => section === title);
		const own = notes.filter(({ section }) => section === title);
		const isNamed = row.length !== 1 || row[0]?.title !== title;
		const top = y + (HEADING + (isNamed ? LABEL : 0)) * unit;
		const placed: PlacedScreen[] = [];
		let line = top;

		for (let at = 0; at < row.length; at += columns) {
			const each = row.slice(at, at + columns);
			const tall = Math.max(...each.map((screen) => sizeOf(screen).h));
			const under = each.some(({ option }) => option !== undefined) ? PICK * unit : 0;
			placed.push(...each.map((screen, x) => ({ screen, x: x * step, y: line, ...sizeOf(screen) })));
			line += tall + under + (at + columns < row.length ? (LABEL + GAP / 2) * unit : 0);
		}

		const tall = own.reduce((sum, { text }) => sum + (noteHeight(text) + GAP / 2) * unit, 0);
		const free = row.length % columns;
		const isBeside = free > 0 && placed.length > 0;
		const noteTop = isBeside ? (placed.at(-1)?.y ?? top) : line + (GAP / 2) * unit;

		sections.push({
			title,
			x: 0,
			y,
			w: columns * step - (GAP / 2) * unit,
			screens: placed,
			column: { x: isBeside ? free * step : 0, y: noteTop, w: NOTE_WIDTH * unit, h: tall },
			notes: own,
			moved: [],
			isNamed,
		});

		y = Math.max(line, tall === 0 ? 0 : noteTop + tall) + BETWEEN * unit;
	}

	return {
		unit,
		sections,
		x: 0,
		y: 0,
		w: Math.max(0, columns * step - (GAP / 2) * unit),
		h: Math.max(0, y - BETWEEN * unit),
	};
}

/** Lays a page out, one row for each section; `sizeOf` says how large a screen shows. */
export function layOut(
	screens: readonly Screen[],
	notes: readonly Note[],
	sizeOf: (screen: Screen) => { readonly w: number; readonly h: number },
): Placed {
	const titles = [...new Set([...screens, ...notes].map(({ section }) => section))];
	const unit = Math.min(PHONE, ...screens.map((screen) => sizeOf(screen).w)) / DRAWN_FOR;
	const rows = titles.map((title) => screens.filter(({ section }) => section === title));
	const widths = rows.map((row) => row.reduce((sum, screen) => sum + sizeOf(screen).w + GAP * unit, 0));
	const widest = Math.max(0, ...widths);
	const sections: PlacedSection[] = [];
	let y = 0;

	for (const [index, title] of titles.entries()) {
		const row = rows[index] ?? [];
		const width = widths[index] ?? 0;
		const own = notes.filter(({ section }) => section === title);
		const still = own.filter(({ spot }) => spot === undefined);
		const isNamed = row.length !== 1 || row[0]?.title !== title;
		const top = y + (HEADING + (isNamed ? LABEL : 0)) * unit;
		// Notes of short rows line up with the others', unless they would stand far from what they are about.
		const beside = widest - width <= 2 * (DRAWN_FOR + GAP) * unit ? widest : width;
		const placed: PlacedScreen[] = [];
		let x = 0;

		for (const screen of row) {
			const { w, h } = sizeOf(screen);
			placed.push({ screen, x, y: top, w, h });
			x += w + GAP * unit;
		}

		const tall = still.reduce((sum, { text }) => sum + (noteHeight(text) + GAP / 2) * unit, 0);
		const h = Math.max(0, tall, ...placed.map((each) => each.h));

		sections.push({
			title,
			x: 0,
			y,
			w: Math.max(0, x - GAP * unit),
			screens: placed,
			column: { x: beside + NOTE_GAP * unit, y: top, w: NOTE_WIDTH * unit, h: tall },
			notes: still,
			moved: own.filter(({ spot }) => spot !== undefined),
			isNamed,
		});

		y = top + h + BETWEEN * unit;
	}

	const moved = sections.flatMap((section) =>
		section.moved.flatMap(({ text, spot }) =>
			spot === undefined
				? []
				: [
						{
							x: section.x + spot.x * unit,
							y: section.y + spot.y * unit,
							w: NOTE_WIDTH * unit,
							h: noteHeight(text) * unit,
						},
					],
		),
	);

	const left = Math.min(0, ...moved.map(({ x }) => x));
	const top = Math.min(0, ...moved.map((note) => note.y));

	const right = Math.max(
		0,
		...sections.map(({ w, column }) => (column.h > 0 ? column.x + column.w : w)),
		...moved.map(({ x, w }) => x + w),
	);

	const foot = Math.max(0, y - BETWEEN * unit, ...moved.map((note) => note.y + note.h));

	return { unit, sections, x: left, y: top, w: right - left, h: foot - top };
}

/** The screen at a point of the canvas. */
export function screenAt(
	{ sections }: Placed,
	point: { readonly x: number; readonly y: number },
): PlacedScreen | undefined {
	return sections
		.flatMap(({ screens }) => screens)
		.find(({ x, y, w, h }) => point.x >= x && point.x <= x + w && point.y >= y && point.y <= y + h);
}

function noteHeight(text: string): number {
	return (
		NOTE_FRAME + text.split("\n").reduce((sum, line) => sum + Math.max(1, Math.ceil(line.length / LETTERS)) * LINE, 0)
	);
}
