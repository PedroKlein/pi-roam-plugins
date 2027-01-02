// What a routine makes of its data, without a server: when it starts, its runs, and a template of it.
import assert from "node:assert/strict";
import { it } from "node:test";
import { type Draft, LEAST, type Run, type When } from "../contract.ts";
import { ended, runsSince, withAsked } from "../src/runs.ts";
import { nextAfter } from "../src/schedule.ts";
import { templateOf } from "../src/templates.ts";

for (const [name, when, zone, after, next] of [
	[
		"weekdays keep their hour over the change of the clocks",
		{ kind: "weekly", days: ["mon", "fri"], at: "08:00" },
		"Europe/Berlin",
		"2027-03-26T12:00:00Z",
		"2027-03-29T06:00:00Z",
	],
	[
		"the 31st is the last day of a shorter month",
		{ kind: "monthly", day: 31, at: "09:30" },
		"America/Sao_Paulo",
		"2027-02-01T00:00:00Z",
		"2027-02-28T12:30:00Z",
	],
	["once", { kind: "once", date: "2027-01-05", at: "18:00" }, "UTC", "2027-01-01T00:00:00Z", "2027-01-05T18:00:00Z"],
] as [string, When, string, string, string][]) {
	it(`schedule: ${name}`, () => {
		const at = Date.parse(next);
		assert.equal(nextAfter(when, zone, Date.parse(after)), at);
		assert.equal(nextAfter(when, zone, at - 1), at);
		assert.notEqual(nextAfter(when, zone, at), at);
	});
}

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

it("makes a template without the person's place, folder, model, session and values", () => {
	const draft = {
		...LEAST,
		place: "place",
		routine: "routine",
		name: "Greet",
		zone: "UTC",
		starts: [
			{ kind: "every", minutes: 60 },
			{ kind: "routine", routine: "other", is: "ended" },
		],
		prompt: "Say hello to {{who}}.",
		rounds: 1,
		model: { provider: "mine", model: "small", thinking: "off" },
		at: { machine: "attic", folder: "/home/ana" },
		blanks: [{ key: "who", label: "Whom", value: "Ana", choices: [], ask: false }],
		tells: { to: { kind: "session", session: "chat" }, when: "always" },
	} as unknown as Draft;

	const { template, tied } = templateOf(draft);
	assert.equal(tied, true);

	assert.deepEqual(template, {
		...LEAST,
		format: "pi-routine/1",
		name: "Greet",
		about: "",
		starts: [{ kind: "every", minutes: 60 }],
		prompt: "Say hello to {{who}}.",
		rounds: 1,
		blanks: [{ key: "who", label: "Whom", value: "", choices: [], ask: false }],
		tells: { to: "inbox", when: "always" },
	});
});
