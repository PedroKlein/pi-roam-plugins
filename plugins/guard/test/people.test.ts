// Several people in one session: whose message led to a command, who may allow it, and who may take that back.
import assert from "node:assert/strict";
import { afterEach, beforeEach, it } from "node:test";
import { editor, participant } from "@earendil-works/pi-roam/v1";
import { World } from "./world.ts";

const bash = (command: string) => ({ tool: "bash", args: { command } });

let world: World;

beforeEach(async () => {
	world = await World.open();
});

afterEach(async () => {
	await world.close();
});

it("asks Editors alone, and says whose message led there", async () => {
	const ana = await world.person("Ana", editor);
	const ben = await world.person("Ben", participant);
	const session = await world.session(["Done.", bash("rm -rf data")]);
	await session.done();
	await session.send("Clean up the old exports.", ben);

	const asked = await world.asked(undefined, ana);
	assert.equal(await world.waiting(ben), 0);
	const waits = async () => (await world.guard((guard) => guard.read.waits.value)).map(({ rules }) => rules);
	assert.deepEqual(await waits(), [["Recursive delete"]]);
	assert.deepEqual(asked.input.prompted, { person: ben.person, name: "Ben", text: "Clean up the old exports." });

	await asked.answer({ decision: "session" });
	await session.done();
	assert.deepEqual(await waits(), []);
	await assert.rejects(world.takeBack(session.id, "recursiveDelete", ben), /or an Editor/);

	await world.takeBack(session.id, "recursiveDelete", await world.person("Carla", editor));
	assert.deepEqual(await world.guard((guard) => guard.read.passes.value), []);
});

it("asks Participants too where a place says so, and lets them take back their own", async () => {
	const ben = await world.person("Ben", participant);
	await world.guard(async ({ edit }, ctx) => edit.setApprovers({ approvers: "participant" }, ctx));
	const session = await world.session([bash("rm -rf data")]);
	await (await world.asked(undefined, ben)).answer({ decision: "session" });
	await session.done();

	await world.takeBack(session.id, "recursiveDelete", ben);
	assert.deepEqual(await world.guard((guard) => guard.read.passes.value), []);
});
