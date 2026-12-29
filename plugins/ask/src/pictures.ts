// What the pictures of options are made of: the tree of a list of files, the cells of a wireframe, and what is wrong
// with one, in words for the agent.
import type { Picture, Wireframe } from "../contract.ts";

type Files = Extract<Picture, { files: unknown }>["files"];
type Listed = Files[number];

/** A file or folder of the tree. A folder has `children`; its `id` is its path. */
export interface FileNode extends Pick<Listed, "change" | "note"> {
	readonly id: string;
	readonly name: string;
	readonly children?: readonly FileNode[];
}

/** A part of a wireframe and the grid lines it lies between, from 1. */
export interface Cell {
	readonly name: string;
	readonly row: number;
	readonly rowEnd: number;
	readonly column: number;
	readonly columnEnd: number;
}

const EMPTY = ".";

export function pictureProblem(picture: Picture): string | undefined {
	if ("files" in picture) {
		return filesProblem(picture.files);
	}

	if ("wireframe" in picture) {
		return wireframeProblem(picture.wireframe);
	}

	return /^\s*(?:```|~~~)/m.test(picture.diagram) ? "give the Mermaid source without a code fence" : undefined;
}

/** The files as a tree, in the order they are listed. */
export function treeOf(files: Files): readonly FileNode[] {
	return level(
		files.map((file) => ({ file, parts: partsOf(file.path), folder: file.path.endsWith("/") })),
		"",
	);
}

/** Only what changes, and the folders on the way to it. */
export function changedOf(nodes: readonly FileNode[]): readonly FileNode[] {
	return nodes.flatMap((node) => {
		const children = changedOf(node.children ?? []);

		if (children.length === 0 && node.change === undefined) {
			return [];
		}

		return [node.children === undefined ? node : { ...node, children }];
	});
}

export function foldersOf(nodes: readonly FileNode[]): string[] {
	return nodes.flatMap(({ id, children }) => (children === undefined ? [] : [id, ...foldersOf(children)]));
}

/** The parts of a wireframe, in the order they first appear. */
export function cellsOf({ rows }: Pick<Wireframe, "rows">): readonly Cell[] {
	const cells = new Map<string, Cell>();

	for (const [row, names] of rows.map(namesOf).entries()) {
		for (const [column, name] of names.entries()) {
			const cell = cells.get(name) ?? { name, row: row + 1, rowEnd: 0, column: column + 1, columnEnd: 0 };

			cells.set(name, {
				...cell,
				rowEnd: row + 2,
				column: Math.min(cell.column, column + 1),
				columnEnd: Math.max(cell.columnEnd, column + 2),
			});
		}
	}

	cells.delete(EMPTY);

	return [...cells.values()];
}

export const columnsOf = ({ rows }: Pick<Wireframe, "rows">): number => namesOf(rows[0] ?? "").length;

interface Entry {
	readonly file: Listed;
	readonly parts: readonly string[];
	readonly folder: boolean;
}

function level(entries: readonly Entry[], above: string): FileNode[] {
	const names = new Set(entries.flatMap(({ parts }) => parts.slice(0, 1)));

	return [...names].map((name) => {
		const id = `${above}${name}`;
		const inside = entries.filter(({ parts }) => parts[0] === name);
		const own = inside.find(({ parts }) => parts.length === 1);

		const below = inside
			.filter(({ parts }) => parts.length > 1)
			.map((each) => ({ ...each, parts: each.parts.slice(1) }));

		const { change, note } = own?.file ?? {};

		return {
			id,
			name,
			...(change === undefined ? {} : { change }),
			...(note === undefined ? {} : { note }),
			...(own?.folder === true || below.length > 0 ? { children: level(below, `${id}/`) } : {}),
		};
	});
}

function filesProblem(files: Files): string | undefined {
	const seen = new Map<string, boolean>();

	for (const { path } of files) {
		const parts = partsOf(path);
		const at = parts.join("/");

		if (parts.length === 0) {
			return `"${path}" names no file`;
		}

		if (seen.has(at)) {
			return `"${path}" is listed twice`;
		}

		seen.set(at, path.endsWith("/"));
	}

	const parent = [...seen.keys()].find((path) =>
		partsOf(path)
			.slice(0, -1)
			.some((_part, index, above) => seen.get(above.slice(0, index + 1).join("/")) === false),
	);

	return parent === undefined ? undefined : `"${parent}" lies in something listed as a file: end a folder with /`;
}

function wireframeProblem({ rows, parts }: Wireframe): string | undefined {
	const names = rows.map(namesOf);
	const columns = columnsOf({ rows });

	if (columns === 0 || names.some((row) => row.length !== columns)) {
		return "every row needs the same number of names";
	}

	for (const { name, row, rowEnd, column, columnEnd } of cellsOf({ rows })) {
		if (!Object.hasOwn(parts, name)) {
			return `"${name}" is in rows but not in parts`;
		}

		const count = names.flat().filter((each) => each === name).length;

		if (count !== (rowEnd - row) * (columnEnd - column)) {
			return `"${name}" is not a rectangle in rows`;
		}
	}

	const unused = Object.keys(parts).find((name) => !names.flat().includes(name));

	return unused === undefined ? undefined : `"${unused}" is in parts but not in rows`;
}

const partsOf = (path: string): string[] => path.split("/").filter((part) => part !== "" && part !== EMPTY);
const namesOf = (row: string): string[] => row.split(/\s+/).filter((name) => name !== "");
