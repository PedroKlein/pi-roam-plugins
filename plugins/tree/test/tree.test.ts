// Where each message goes in the drawing: the way to where the chat stands in one lane, the branches beside it.
import assert from "node:assert/strict";
import { it } from "node:test";
import { ids } from "@earendil-works/pi-roam/v1/testing";
import type { Branch } from "../contract.ts";
import { type Tree, treeOf } from "../src/tree.ts";

const key = ids.conversation;

it("puts the branches a chat left beside the way to where it stands", () => {
	const tree = treeOf(
		[
			branch("1", undefined, [10, "Move the sessions"], [20, "Redis or Postgres?"], [30, "Go with Postgres"]),
			{ ...branch("2", ["1", 25], [40, "Try Redis"], [50, "Add it to compose"]), name: "Redis" },
			branch("3", ["2", 45], [60, "Use the hosted one"]),
			branch("4", ["1", 35], [70, "Add an index"]),
		],
		key("4"),
	);

	assert.deepEqual(drawn(tree), [
		"0 | > Move the sessions",
		"0 | > Redis or Postgres?",
		"1<0 |0 Try Redis [Redis]",
		"2<1 |0,1 Use the hosted one",
		"1 |0 Add it to compose",
		"0 | > Go with Postgres",
		"0 | > Add an index",
	]);

	assert.deepEqual([tree.messages, tree.branches, tree.isNew], [7, 4, false]);
});

it("leaves a hidden branch out with those that leave it, unless the chat stands there", () => {
	const branches = [
		branch("1", undefined, [10, "One"], [20, "Two"]),
		{ ...branch("2", ["1", 15], [30, "Other"]), hiddenAt: 5 },
		branch("3", ["2", 35], [40, "Further"]),
	];

	const tree = treeOf(branches, key("1"));
	assert.deepEqual([tree.messages, tree.branches], [2, 1]);

	assert.deepEqual(
		tree.hidden.map(({ node, messages }) => [node.turn?.said, messages]),
		[["Other", 2]],
	);

	const there = treeOf(branches, key("3"));
	assert.deepEqual([there.messages, there.hidden.length], [4, 0]);
});

it("draws the same messages around another branch once the chat goes there", () => {
	const branches = [
		{ ...branch("1", undefined, [10, "One"], [20, "Two"], [30, "Three"]), name: "First" },
		{ ...branch("2", ["1", 15], [40, "Two, better"]), name: "Better" },
	];

	assert.deepEqual(drawn(treeOf(branches, key("2"))), [
		"0 | > One",
		"1<0 |0 Two [First]",
		"1 |0 Three",
		"0 | > Two, better [Better]",
	]);

	assert.deepEqual(drawn(treeOf(branches, key("1"))), [
		"0 | > One [First]",
		"1<0 |0 Two, better [Better]",
		"0 | > Two",
		"0 | > Three",
	]);
});

it("finds where a branch of a branch starts, also before the first one's own messages", () => {
	const tree = treeOf(
		[
			branch("1", undefined, [10, "One"], [20, "Two"]),
			branch("2", ["1", 25], [30, "Three"]),
			branch("3", ["2", 15], [40, "Two, better"]),
		],
		key("3"),
	);

	assert.deepEqual(
		tree.path.map(({ turn }) => turn?.said),
		["One", "Two, better"],
	);
});

it("shows an empty branch only while the chat stands on it", () => {
	const branches = [
		branch("1", undefined, [10, "One"], [20, "Two"]),
		branch("2", ["1", 15]),
		branch("3", undefined, [30, "One, anew"]),
	];

	assert.deepEqual(drawn(treeOf(branches, key("1"))), ["0 | > One", "0 | > Two", "0 | One, anew"]);
	const onEmpty = treeOf(branches, key("2"));
	assert.deepEqual(drawn(onEmpty), ["0 | > One", "1<0 |0 Two", "0 | > new", "0 | One, anew"]);
	assert.deepEqual([onEmpty.isNew, onEmpty.branches], [true, 2]);
	assert.equal(treeOf([branch("1", undefined)], key("1")).isNew, false);
});

function branch(
	conversation: string,
	from: readonly [string, number] | undefined,
	...turns: readonly (readonly [number, string])[]
): Branch {
	return {
		conversation: key(conversation),
		...(from === undefined ? {} : { from: { conversation: key(from[0]), at: ids.entry(from[1]) } }),
		working: false,
		turns: turns.map(([entry, said]) => ({ entry: ids.entry(entry), said, byPerson: true, at: entry })),
	};
}

/** Each row as its lane, the lane it leaves, the lanes that pass, whether it is on the way (`>`), and its words. */
const drawn = ({ rows }: Tree): string[] =>
	rows.map(({ lane, leaves, passing, onPath, node, name }) =>
		[
			`${String(lane)}${leaves === undefined ? "" : `<${String(leaves)}`}`,
			`|${passing.join()}`,
			...(onPath ? [">"] : []),
			node.turn?.said ?? "new",
			...(name === undefined ? [] : [`[${name}]`]),
		].join(" "),
	);
