// How a session's branches lie as one tree: which messages lead to where the chat stands, and the lines beside them.
import type { ConversationKey } from "@earendil-works/pi-roam/v1/harness";
import type { Branch, Turn } from "../contract.ts";

/** A message in the tree, or, without `turn`, the start of a branch that has no message yet. */
export interface Node {
	readonly turn: Turn | undefined;
	readonly branch: Branch;
	readonly before: Node | undefined;
	/** What was said next, one per branch, the oldest first. */
	readonly after: Node[];
}

/** A node with its place in the drawing: lane 0 holds the way to where the chat stands. */
export interface Row {
	readonly node: Node;
	readonly lane: number;
	/** The lane this one leaves here. */
	readonly leaves: number | undefined;
	readonly up: boolean;
	readonly down: boolean;
	/** The lanes that pass by. */
	readonly passing: readonly number[];
	readonly onPath: boolean;
	/** Whether lane 0 is that way here: a chat begun anew has trees of its own below it. */
	readonly inMainTree: boolean;
	/** How many other branches part after it, for the folded tree. */
	readonly others: number;
	/** The name of the branch that starts here. */
	readonly name: string | undefined;
}

export interface Tree {
	readonly rows: readonly Row[];
	/** The messages up to where the chat stands, the first one first. */
	readonly path: readonly Node[];
	readonly messages: number;
	readonly branches: number;
	/** Whether the chat stands on a branch that has no message of its own yet, though the session has some. */
	readonly isNew: boolean;
	/** The branches someone hid, by the first message each takes out of the tree; the newest first. */
	readonly hidden: readonly Hidden[];
}

export interface Hidden {
	readonly node: Node;
	readonly messages: number;
	readonly at: number;
}

/** The tree of `branches`, which come before those that leave them, for a chat that stands on `main`. */
export function treeOf(branches: readonly Branch[], main: ConversationKey): Tree {
	const own = new Map<ConversationKey, Node[]>();
	const starts: Node[] = [];
	const known = new Map(branches.map((branch) => [branch.conversation, branch]));

	const lastBefore = (from: Branch["from"], upTo = Number.POSITIVE_INFINITY): Node | undefined => {
		if (from === undefined) {
			return undefined;
		}

		const at = Math.min(from.at, upTo);

		return (
			own.get(from.conversation)?.findLast(({ turn }) => turn !== undefined && turn.entry <= at) ??
			lastBefore(known.get(from.conversation)?.from, at)
		);
	};

	const add = (branch: Branch, turn: Turn | undefined, before: Node | undefined): Node => {
		const node = { turn, branch, before, after: [] };
		(before?.after ?? starts).push(node);

		return node;
	};

	for (const branch of branches) {
		const nodes: Node[] = [];
		own.set(branch.conversation, nodes);

		for (const turn of branch.turns) {
			nodes.push(add(branch, turn, nodes.at(-1) ?? lastBefore(branch.from)));
		}
	}

	const sent = branches.reduce((count, { turns }) => count + turns.length, 0);
	const current = known.get(main);
	const isNew = current?.turns.length === 0 && sent > 0;
	const tip = isNew ? add(current, undefined, lastBefore(current.from)) : own.get(main)?.at(-1);
	const path: Node[] = [];

	for (let node = tip; node !== undefined; node = node.before) {
		path.unshift(node);
	}

	const onPath = new Set(path);
	const hidden: Hidden[] = [];
	const left = new Set<Branch>();
	let messages = 0;

	const keep = (nodes: Node[]): void => {
		const shown = nodes.filter((node) => {
			const at = onPath.has(node) ? undefined : node.branch.hiddenAt;

			if (at !== undefined) {
				hidden.push({ node, messages: countFrom(node), at });
			}

			return at === undefined;
		});

		nodes.splice(0, nodes.length, ...shown);

		for (const node of shown) {
			if (node.turn !== undefined) {
				messages++;
				left.add(node.branch);
			}

			keep(node.after);
		}
	};

	keep(starts);
	const first = starts.toSorted((a, b) => Number(onPath.has(b)) - Number(onPath.has(a)));

	return {
		rows: first.flatMap((start) =>
			laneFrom(start, onPath, main, {
				lane: 0,
				leaves: undefined,
				passing: [],
				inMainTree: onPath.has(start),
			}),
		),
		path,
		messages,
		branches: left.size,
		isNew,
		hidden: hidden.toSorted((a, b) => b.at - a.at),
	};
}

function countFrom({ turn, after }: Node): number {
	return after.reduce((count, next) => count + countFrom(next), turn === undefined ? 0 : 1);
}

/** The rows of the lane that starts at `start`, those of the branches that leave it among them. */
function laneFrom(
	start: Node,
	onPath: ReadonlySet<Node>,
	main: ConversationKey,
	{ lane, leaves, passing, inMainTree }: Pick<Row, "lane" | "leaves" | "passing" | "inMainTree">,
): Row[] {
	const rows: Row[] = [];
	let node: Node | undefined = start;

	while (node !== undefined) {
		const at: Node = node;
		const next = nextInLane(at, onPath);
		const sides = at.after.filter((each) => each !== next);
		const isPath = onPath.has(at);
		const isStart = isPath ? at.branch.conversation === main && at.branch.turns[0] === at.turn : at === start;

		rows.push({
			node: at,
			lane,
			leaves: at === start ? leaves : undefined,
			up: at !== start,
			down: at.after.length > 0,
			passing,
			onPath: isPath,
			inMainTree,
			others: sides.length,
			name: isStart ? at.branch.name : undefined,
		});

		sides.forEach((side, index) => {
			const goesOn = next !== undefined || index < sides.length - 1;
			const beside = goesOn ? [...passing, lane] : passing;
			rows.push(...laneFrom(side, onPath, main, { lane: lane + 1, leaves: lane, passing: beside, inMainTree }));
		});

		node = next;
	}

	return rows;
}

function nextInLane(node: Node, onPath: ReadonlySet<Node>): Node | undefined {
	return (
		node.after.find((each) => onPath.has(each)) ??
		(onPath.has(node) ? undefined : node.after.find((each) => each.branch === node.branch))
	);
}
