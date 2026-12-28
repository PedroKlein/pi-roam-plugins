// Which runs a pet tells of, from the sessions' list before and after.
import assert from "node:assert/strict";
import { it } from "node:test";
import type { SelectionRow, WorkspaceId } from "@earendil-works/pi-roam/v1";
import { ids } from "@earendil-works/pi-roam/v1/testing";
import type { Owned } from "../contract.ts";
import { keeperOf } from "../src/care.ts";
import { Runs, sessionStateOf } from "../src/runs.ts";
import { FIRST } from "../src/starters.ts";

const MINUTE = 60_000;

const list = (busy: number, answeredAt: number, run?: string): readonly SelectionRow[] =>
	[
		{ row: "copy", name: "Copy", parent: "shop", summary: { busy, answeredAt, run, reason: "No answer" } },
	] as unknown as readonly SelectionRow[];

it("tells of a run that took over a minute and answered", () => {
	const runs = new Runs();
	assert.deepEqual(runs.ended(list(0, 1), 0), []);
	assert.deepEqual(runs.ended(list(1, 1), 0), []);
	assert.deepEqual(runs.ended(list(1, 5), MINUTE), []);
	const [ended] = runs.ended(list(0, 9), 12 * MINUTE);
	assert.deepEqual([ended?.name, ended?.minutes, ended?.failed], ["Copy", 12, undefined]);
	assert.deepEqual(runs.ended(list(0, 9), 13 * MINUTE), []);
});

it("says nothing of short runs, stopped ones, and those before it looked", () => {
	const runs = new Runs();
	assert.deepEqual(runs.ended(list(0, 9, "failed"), 0), []);
	runs.ended(list(1, 9), 0);
	assert.deepEqual(runs.ended(list(0, 10), MINUTE / 2), []);
	runs.ended(list(1, 10), MINUTE);
	assert.deepEqual(runs.ended(list(0, 10), 5 * MINUTE), []);
});

it("tells of a short run when it said it would, once", () => {
	const runs = new Runs();
	runs.ended(list(0, 1), 0);
	runs.promise("copy" as WorkspaceId);
	runs.ended(list(1, 1), 10);
	assert.deepEqual([runs.ended(list(0, 20), 20)[0]?.name], ["Copy"]);
	runs.ended(list(1, 20), 30);
	assert.deepEqual(runs.ended(list(0, 40), 40), []);
});

it("tells of a failure however short, once", () => {
	const runs = new Runs();
	runs.ended(list(0, 1), 0);
	assert.equal(runs.ended(list(0, 1, "failed"), 10)[0]?.failed, "No answer");
	assert.deepEqual(runs.ended(list(0, 1, "failed"), 20), []);
});

it("tells of a run that failed before its new session was seen", () => {
	const runs = new Runs();
	runs.ended(list(0, 1), 0);
	const [row] = list(0, 0, "failed");
	assert.ok(row !== undefined);
	const both = [...list(0, 1), { ...row, row: "aliases" as typeof row.row, name: "Aliases" }];

	assert.deepEqual(
		runs.ended(both, 10).map(({ name }) => name),
		["Aliases"],
	);

	assert.deepEqual(runs.ended(both, 20), []);
});

it("leaves a session to the pet nearest above it", () => {
	const [team, shop, setup] = [ids.workspace("team"), ids.workspace("shop"), ids.workspace("setup")];
	const owned = (id: string, place: Owned["place"]): Owned => ({ id, pet: FIRST, place });
	const pets = [owned("team", team), owned("rest", null), owned("shop", shop), owned("company", null)];
	assert.equal(keeperOf(pets, [shop, team])?.id, "shop");
	assert.equal(keeperOf(pets, [setup, team])?.id, "team");
	assert.equal(keeperOf(pets, [setup])?.id, "rest");
	assert.equal(keeperOf([owned("only", shop)], [setup])?.id, "only");
	assert.equal(keeperOf([], [setup]), undefined);
});

it("says how a session's agent is doing", () => {
	const stateOf = (rows: readonly SelectionRow[]) => rows.map((row) => sessionStateOf(row, 5 * MINUTE)).join("");
	assert.match(stateOf(list(1, 9)), /works right now/);
	assert.match(stateOf(list(0, 9, "failed")), /last run failed/);
	assert.match(stateOf(list(0, 2 * MINUTE)), /finished its answer 3 minutes ago/);
	assert.match(stateOf(list(0, 0)), /asked nothing yet/);
});
