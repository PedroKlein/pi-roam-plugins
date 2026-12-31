import assert from "node:assert/strict";
import { after, before, describe, it, mock } from "node:test";
import { DAY_MS } from "../contract.ts";
import { answerIn, must, newWorld, parentOf, send, sentNow, type World } from "./world.ts";

const HOUR_MS = 3_600_000;

describe("temporary sessions", () => {
	let w: World;

	before(async () => {
		w = await newWorld();
	});

	after(async () => {
		mock.timers.reset();
		await w.close();
	});

	it("are deleted a day after their last use, and only those still in the temporary place", async () => {
		const quick = must((await send(w, "A quick question", { kind: "temporary" })).session);
		const work = must((await send(w, "Work on my-tools")).session);
		await answerIn(w, quick);
		await answerIn(w, work);
		const now = Date.now();

		mock.timers.enable({ apis: ["Date"], now: now + DAY_MS - HOUR_MS });
		await w.restart();
		assert.notEqual(await parentOf(w, quick), undefined);

		mock.timers.setTime(now + DAY_MS + HOUR_MS);
		await w.restart();
		await w.gone(quick);
		assert.equal(await parentOf(w, work), w.setup);

		assert.deepEqual(
			(await sentNow(w)).map(({ text }) => text),
			["Work on my-tools"],
		);
	});
});
