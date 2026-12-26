import assert from "node:assert/strict";
import { it } from "node:test";
import type { Connection } from "../src/connections.ts";
import { layoutGroups, layoutMap, NODE } from "../src/map-layout.ts";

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

it("keeps what shares a frame together, everything else outside it", () => {
	const theirs = ["x", "y"];
	const own = ["a", "b", "c"];
	const edges = [link("a", "x"), link("b", "y"), link("c", "b"), link("a", "b")];
	const { nodes, frames } = layoutMap([...own, ...theirs], edges, (id) => (theirs.includes(id) ? "other" : undefined));

	const inFrame = (id: string): boolean => {
		const at = nodes.get(id);
		assert.ok(at);

		return frames.some(
			(f) => at.x + NODE.width > f.x && at.x < f.x + f.width && at.y + NODE.height > f.y && at.y < f.y + f.height,
		);
	};

	assert.ok(theirs.every(inFrame));
	assert.ok(!own.some(inFrame));
});

it("points an arrow at the end of each line, one that goes back too", () => {
	const { nodes, edges } = layoutMap(["a", "b"], [link("a", "b"), link("b", "a")]);

	for (const { edge, heads } of edges) {
		const from = nodes.get(edge.from);
		const to = nodes.get(edge.to);
		assert.ok(from && to);
		const back = from.x > to.x;
		assert.deepEqual(heads, [{ x: back ? to.x + NODE.width : to.x, y: to.y + NODE.height / 2, back }]);
	}
});

it("puts groups side by side, a group right of those pointing to it", () => {
	const groups = [
		{ id: "docs", framed: true, ids: ["guide", "docs"] },
		{ id: "shop", framed: true, ids: ["infra", "cart"] },
	];

	const { frames, width } = layoutGroups(groups, [link("infra", "cart"), link("infra", "guide")], {
		width: 100,
		height: 40,
		gap: 20,
	});

	const [shop, docs] = ["shop", "docs"].map((id) => frames.find((f) => f.id === id));
	assert.ok(shop && docs);
	assert.ok(shop.x + shop.width < docs.x);
	assert.ok(docs.x + docs.width <= width);
});
