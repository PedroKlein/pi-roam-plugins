// What a routine makes of the runs that it keeps.
import assert from "node:assert/strict";
import { it } from "node:test";
import type { Run } from "../contract.ts";
import { ended, runsSince, withAsked } from "../src/runs.ts";

const after = (count: number): Run[] => {
	let runs: Run[] = [];

	for (let each = 0; each < count; each += 1) {
		runs = withAsked(runs, "Run now").map((run) => (run.state === "waiting" ? ended(run, "done", "") : run));
	}

	return runs;
};

it("says when it no longer keeps every run since a time, so a cost isn't taken for a whole month's", () => {
	const before = Date.now() - 1;

	assert.equal(runsSince(after(3), before).whole, true);
	assert.equal(runsSince(after(60), before).whole, false);
	assert.deepEqual(runsSince(after(60), Date.now() + 1), { runs: [], whole: true });
});
