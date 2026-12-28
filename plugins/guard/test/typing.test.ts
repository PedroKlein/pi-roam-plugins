import assert from "node:assert/strict";
import { it } from "node:test";
import { EMPTY, typed } from "../src/typing.ts";

const TYPED: readonly (readonly [readonly string[], string, string])[] = [
	[["ls", "Enter"], "ls\n", ""],
	[["ls\nrm", " x"], "ls\n", "rm x"],
	[["rm", "Space", "a", "C-m"], "rm a\n", ""],
	[["rm -rf x", "C-c", "ls", "Enter"], "ls\n", ""],
	[["-rf x", "Home", "rm ", "Enter"], "rm -rf x\n", ""],
	[["rm -rx", "BSpace", "f y", "^M"], "rm -rf y\n", ""],
	[["echo no", "C-w", "yes", "Tab", "Escape", "Enter"], "echo yes\n", ""],
];

for (const [keys, sent, left] of TYPED) {
	it(`reads ${JSON.stringify(keys)}`, () => {
		const { sent: lines, line } = typed(EMPTY, keys);
		assert.deepEqual([lines, line.before + line.after], [sent, left]);
	});
}
