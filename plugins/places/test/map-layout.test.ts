import assert from "node:assert/strict";
import { it } from "node:test";
import type { Connection } from "../src/connections.ts";
import { layoutMap, NODE } from "../src/map-layout.ts";

const link = (from: string, to: string): Connection => ({ from, to, kind: "depends-on", note: "" });

it("puts a repo right of every repo pointing to it", () => {
	const { nodes } = layoutMap(["c", "a", "b"], [link("a", "b"), link("b", "c"), link("a", "c")]);
	const x = (repo: string): number => nodes.get(repo)?.x ?? Number.NaN;

	assert.ok(x("a") < x("b"));
	assert.ok(x("b") < x("c"));
});

it("keeps every repo inside the map and off the others, loops and lone repos included", () => {
	const repos = ["a", "b", "c", "alone"];
	const { nodes, edges, width, height } = layoutMap(repos, [link("a", "b"), link("b", "c"), link("c", "a")]);

	assert.equal(edges.length, 3);
	assert.equal(new Set([...nodes.values()].map(({ x, y }) => `${String(x)} ${String(y)}`)).size, repos.length);

	for (const { x, y } of nodes.values()) {
		assert.ok(x >= 0 && x + NODE.width <= width);
		assert.ok(y >= 0 && y + NODE.height <= height);
	}
});

it("leads a line that skips a column past the repos in it", () => {
	const { nodes, edges } = layoutMap(["a", "b", "c"], [link("a", "b"), link("b", "c"), link("a", "c")]);
	const middle = nodes.get("b");
	const level = /(\d+(?:\.\d+)?)H/.exec(edges[2]?.path ?? "");
	assert.ok(middle && level);

	const [before = ""] = edges[2]?.path.split("H") ?? [];
	const y = Number(before.trim().split(" ").at(-1));
	assert.ok(y < middle.y || y > middle.y + NODE.height);
});
