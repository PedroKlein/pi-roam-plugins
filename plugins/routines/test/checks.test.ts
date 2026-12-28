// The check of a routine: which starts become a run, what the run is told, and what a check that fails does.
import assert from "node:assert/strict";
import { rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { afterEach, beforeEach, it } from "node:test";
import { BACKGROUND_CONTEXT as context, until, type WorkspaceId, withTicks } from "@earendil-works/pi-roam/v1";
import { person } from "@earendil-works/pi-roam/v1/testing";
import { Check, type Checking, type Draft } from "../contract.ts";
import {
	as,
	draftIn,
	endWorld,
	held,
	must,
	newWorld,
	runEnds,
	runsWhen,
	save,
	soon,
	statusWhen,
	talkWith,
	type World,
} from "./world.ts";

const realNow = Date.now;
let w: World | undefined;

beforeEach(() => {
	Date.now = realNow;
});

afterEach(async () => {
	Date.now = realNow;

	if (w !== undefined) {
		await endWorld(w);
		w = undefined;
	}
});

const HOURLY = { kind: "every", minutes: 60 } as const;

async function checking(check: Checking, change: Partial<Draft> = {}): Promise<[World, WorkspaceId]> {
	w = await newWorld(["Looked at it."]);

	return [w, await save(w, "on", draftIn(w, { starts: [HOURLY], check, ...change }))];
}

/** An hour goes by, and the check says something. */
async function anHourOn(world: World, routine: WorkspaceId): Promise<{ readonly said: string; readonly note: string }> {
	await statusWhen(world, routine, ({ next }) => next > Date.now());
	const from = Date.now;
	const before = from() + 60 * 60_000;
	Date.now = () => from() + 61 * 60_000;

	return as(world, world.owner, async (ctx) => {
		const check = must(withTicks(await held(Check, routine, ctx), "see"));

		return structuredClone(
			await soon(
				until(check.last, ({ at }) => at > before, ctx),
				() => "the check",
			),
		);
	});
}

it("starts no run while its check prints nothing, and tells the run what it printed", async () => {
	const [world, routine] = await checking({ command: "cat waiting.txt 2>/dev/null", changed: false });
	assert.equal((await anHourOn(world, routine)).said, "nothing");
	assert.deepEqual(await runsWhen(world, routine, () => true), []);

	await writeFile(join(world.folder, "waiting.txt"), "Review 41 waits\n");
	assert.equal((await anHourOn(world, routine)).said, "go");
	const run = await runEnds(world, routine);
	assert.deepEqual({ state: run.state, why: run.why }, { state: "done", why: "Every hour" });
	assert.match(await talkWith(world, must(run.session), "Looked"), /Review 41 waits/);
	assert.deepEqual(world.server.errors, []);
});

it("starts again only for something new, when it says so", async () => {
	const [world, routine] = await checking({ command: "cat version.txt", changed: true });
	const version = join(world.folder, "version.txt");
	await writeFile(version, "1.0");
	assert.equal((await anHourOn(world, routine)).said, "go");
	await runEnds(world, routine);

	assert.equal((await anHourOn(world, routine)).said, "nothing");
	assert.equal((await runsWhen(world, routine, () => true)).length, 1);

	await writeFile(version, "2.0");
	assert.equal((await anHourOn(world, routine)).said, "go");
	await runEnds(world, routine, 2);
});

it("starts no second run for what one under way was told", async () => {
	const change = { prompt: "", command: "sleep 12", atOnce: 2 };
	const [world, routine] = await checking({ command: "echo Review 41 waits", changed: true }, change);
	assert.equal((await anHourOn(world, routine)).said, "go");
	assert.equal((await anHourOn(world, routine)).said, "nothing");
	assert.equal((await runsWhen(world, routine, () => true)).length, 1);
});

it("fails a run whose check fails, and pauses like after any failure", async () => {
	const [world, routine] = await checking({ command: "cat version.txt", changed: false }, { failures: 1 });
	const last = await anHourOn(world, routine);
	assert.equal(last.said, "failed");
	assert.match(last.note, /version\.txt/);
	const run = await runEnds(world, routine);
	assert.equal(run.state, "failed");
	assert.match(run.note, /The check failed: .*version\.txt/);
	assert.equal((await statusWhen(world, routine, ({ paused }) => paused !== null)).paused?.why, "failures");
});

it("runs in any case when a person starts it, and is told the same", async () => {
	w = await newWorld(["Looked at it."]);
	const check = { command: "true", changed: false };
	const quiet = await save(w, "once", draftIn(w, { check }));
	const { state, session } = await runEnds(w, quiet);
	assert.equal(state, "done");
	assert.match(await talkWith(w, must(session), "Looked"), /Its check found nothing to do/);

	const loud = await save(w, "once", draftIn(w, { check: { ...check, command: "echo Three wait" } }));
	const run = await runEnds(w, loud);
	assert.match(await talkWith(w, must(run.session), "Looked"), /Three wait/);
});

it("is changed and taken away with the draft", async () => {
	const [world, routine] = await checking({ command: "echo one", changed: false });
	const again = draftIn(world, { routine, starts: [HOURLY] });
	await save(world, "on", { ...again, check: { command: "true", changed: true } });
	assert.equal((await anHourOn(world, routine)).said, "nothing");
	await save(world, "on", again);
	await statusWhen(world, routine, ({ next }) => next > Date.now());
	const from = Date.now;
	Date.now = () => from() + 61 * 60_000;
	assert.equal((await runEnds(world, routine)).state, "done");
});

it("lets nobody have it run as somebody else", async () => {
	const [world, routine] = await checking({ command: "touch ran", changed: false });
	const ana = await person(world.server, { name: "Ana", in: [world.place], role: "editor" }, context);

	await assert.rejects(
		as(world, ana, async (ctx) =>
			withTicks(await held(Check, routine, ctx), "work")?.ask(
				{ run: "mine", person: world.owner.person, values: [], at: null },
				ctx,
			),
		),
		/Only the routine's own clock/,
	);

	await assert.rejects(rm(join(world.folder, "ran")), /ENOENT/);
});
