// The hours in which a pet sleeps, by the clock of whoever looks.
import assert from "node:assert/strict";
import { it } from "node:test";
import { isQuietAt, quietEnds } from "../src/quiet.ts";

const HOUR = 60;
/** Friday, 1 January 2027. */
const at = (day: number, hour: number, minute = 0): number => new Date(2027, 0, day, hour, minute).getTime();
const NIGHT = { from: 19 * HOUR, to: 8 * HOUR, weekends: false };

it("sleeps past midnight, and ends on the minute", () => {
	assert.ok(!isQuietAt(NIGHT, at(1, 18, 59)));
	assert.ok(isQuietAt(NIGHT, at(1, 19)));
	assert.ok(isQuietAt(NIGHT, at(2, 7, 59)));
	assert.ok(!isQuietAt(NIGHT, at(2, 8)));
	assert.equal(quietEnds(NIGHT, at(1, 23, 30)), at(2, 8));
});

it("sleeps within a day, and not at all with only one time", () => {
	const noon = { from: 12 * HOUR, to: 13 * HOUR, weekends: false };
	assert.ok(isQuietAt(noon, at(4, 12, 30)));
	assert.ok(!isQuietAt(noon, at(4, 13)));
	assert.ok(!isQuietAt({ from: 12 * HOUR, weekends: false }, at(4, 12, 30)));
});

it("sleeps through a weekend with the nights around it", () => {
	const all = { ...NIGHT, weekends: true };
	assert.ok(isQuietAt(all, at(2, 12)));
	assert.ok(!isQuietAt(all, at(4, 12)));
	assert.equal(quietEnds(all, at(1, 20)), at(4, 8));
	assert.equal(quietEnds({ weekends: true }, at(2, 1)), at(4, 0));
});
