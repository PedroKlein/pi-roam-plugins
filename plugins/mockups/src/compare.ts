// How a built page differs from its mockup, part by part as a person would say it. The built page needs no names: a
// part is found by its words, what it is, and where it stands.
import type { PartLook, ReadPage, ReadPart } from "../artifacts/studio.ts";
import type { Difference } from "../contract.ts";

const ENOUGH = 0.5;
const OFF_BY = 3;

/** How many of the mockup's parts were looked for, and those that differ. */
export function compare(
	mockup: ReadPage,
	built: ReadPage,
	labels: ReadonlyMap<string, string>,
): { readonly parts: number; readonly differences: Difference[] } {
	const wanted = mockup.parts.filter(({ name, text, role }) => name !== "" || text !== "" || role === "button");
	const found = paired(wanted, built.parts);
	const nameOf = namer(mockup.colours, labels);

	const differences = wanted.flatMap((part): Difference[] => {
		const there = found.get(part);
		const called = part.name || part.text || part.full.slice(0, 60) || part.role;

		if (there === undefined) {
			// Only a way to group things: what is in it is looked for by itself.
			if (part.text === "" && wanted.some((each) => each !== part && isIn(each, part) && found.has(each))) {
				return [];
			}

			return [{ part: called.slice(0, 120), built: "", mockup: part.full.slice(0, 80), drawnAt: frameOf(part) }];
		}

		const said = told(part, there, nameOf);

		return said.length === 0
			? []
			: [
					{
						part: called.slice(0, 120),
						built: said
							.map(([now]) => now)
							.join(", ")
							.slice(0, 300),
						mockup: said
							.map(([, drawn]) => drawn)
							.join(", ")
							.slice(0, 300),
						at: frameOf(there),
						drawnAt: frameOf(part),
					},
				];
	});

	return { parts: wanted.length, differences: differences.slice(0, 100) };
}

function isIn({ box: [x, y, w, h] }: ReadPart, { box: [left, top, wide, high] }: ReadPart): boolean {
	return x >= left && y >= top && x + w <= left + wide && y + h <= top + high;
}

/** Finds each part of the mockup on the built page, the surest first. */
function paired(wanted: readonly ReadPart[], there: readonly ReadPart[]): Map<ReadPart, ReadPart> {
	const chances = wanted
		.flatMap((part) => there.map((each) => ({ part, each, score: likeness(part, each) })))
		.filter(({ score }) => score >= ENOUGH)
		.toSorted((a, b) => b.score - a.score);

	const found = new Map<ReadPart, ReadPart>();
	const taken = new Set<ReadPart>();

	for (const { part, each } of chances) {
		if (!found.has(part) && !taken.has(each)) {
			found.set(part, each);
			taken.add(each);
		}
	}

	return found;
}

function likeness(part: ReadPart, each: ReadPart): number {
	if (part.role !== each.role && (part.role === "field" || each.role === "field")) {
		return 0;
	}

	if ((part.text === "") !== (each.text === "")) {
		return 0;
	}

	const words = part.full === "" && each.full === "" ? 0.6 : alike(part.text || part.full, each.text || each.full);
	const away = Math.abs(part.box[0] - each.box[0]) + Math.abs(part.box[1] - each.box[1]) / 2;
	const size = part.text === "" ? Math.abs(part.box[3] - each.box[3]) / 400 : 0;

	return words + (part.role === each.role ? 0.15 : 0) - Math.min(0.45, away / 900) - Math.min(0.3, size);
}

function alike(a: string, b: string): number {
	const [x, y] = [a, b].map((text) => new Set(text.toLowerCase().split(" ")));

	if (x === undefined || y === undefined) {
		return 0;
	}

	return [...x].filter((word) => y.has(word)).length / Math.max(x.size, y.size);
}

type NameOf = (colour: string) => string;

function told(part: ReadPart, there: ReadPart, nameOf: NameOf): [string, string][] {
	const [a, b] = [there.look, part.look];
	const pairs: [string, string][] = [];

	const add = (isOther: boolean, say: (look: PartLook) => string): void => {
		if (isOther) {
			pairs.push([say(a), say(b)]);
		}
	};

	if (part.text !== there.text) {
		pairs.push([`says “${there.text.slice(0, 80)}”`, `says “${part.text.slice(0, 80)}”`]);
	}

	if (part.text !== "") {
		add(!isNear(a.colour, b.colour), ({ colour }) => nameOf(colour));
		add(Math.abs(a.weight - b.weight) >= 100, ({ weight }) => weightOf(weight));
		add(Math.abs(a.size - b.size) >= 1, ({ size }) => `${String(size)} px text`);
	}

	add(!isNear(a.background, b.background), ({ background }) =>
		background === "none" ? "no fill" : `filled ${nameOf(background)}`,
	);

	add(!isNear(a.border, b.border), ({ border }) => (border === "none" ? "no border" : `${nameOf(border)} border`));
	add(Math.abs(a.corners - b.corners) > 1, ({ corners }) => `${String(corners)} px corners`);

	const isBox = part.role === "button" || part.role === "field" || b.background !== "none" || b.border !== "none";

	for (const [at, word] of [
		[3, "high"],
		[2, "wide"],
	] as const) {
		if (isBox && Math.abs(part.box[at] - there.box[at]) > OFF_BY) {
			pairs.push([`${String(there.box[at])} px ${word}`, `${String(part.box[at])} px ${word}`]);
		}
	}

	return pairs;
}

const WEIGHTS = [
	[700, "bold"],
	[600, "semibold"],
	[500, "medium"],
] as const;

const weightOf = (weight: number): string => WEIGHTS.find(([from]) => weight >= from)?.[1] ?? "normal";

const partsOf = (colour: string): number[] => [1, 3, 5].map((at) => Number.parseInt(colour.slice(at, at + 2), 16));

function isNear(a: string, b: string): boolean {
	if (a === b || a === "none" || b === "none") {
		return a === b;
	}

	const other = partsOf(b);

	return partsOf(a).every((part, at) => Math.abs(part - (other[at] ?? 0)) <= 4);
}

/** Says a colour by its token's label where the look has one. */
function namer(colours: ReadPage["colours"], labels: ReadonlyMap<string, string>): NameOf {
	const known = Object.entries(colours).filter(([name]) => labels.has(name));

	return (colour) => {
		const name = known.find(([, each]) => isNear(each, colour))?.[0];

		return name === undefined ? colour : (labels.get(name) ?? colour);
	};
}

function frameOf({ box: [x, y, w, h] }: ReadPart): Difference["drawnAt"] {
	return { x, y, w, h };
}
