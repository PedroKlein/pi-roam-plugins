// A long coordinator's chat is summarized for a coordinator, not for coding work.
import assert from "node:assert/strict";
import { afterEach, beforeEach, it } from "node:test";
import { type LiveModel, liveModel } from "./live-model.ts";
import { answersWith, compact, endWorld, newWorld, say, script, start, talkWith, type World } from "./world.ts";

let asked: string[];
let summary: string;
let model: LiveModel;
let w: World;

beforeEach(async () => {
	asked = [];
	summary = "People want the login fixed. Always propose first.";

	model = await liveModel((held) => {
		if (!held.includes("You summarize")) {
			return held.includes("context summarization") ? "Roam's own words." : "A name";
		}

		asked.push(held);

		return summary;
	});

	w = await newWorld(["Fixed the login."]);
});

/** A coordinator with one finished thread, on a model that holds 128,000 tokens or a million. */
const begin = async (name?: string): Promise<void> => {
	await answersWith(w, w.session, model.at("c"), name);
	model.next("c", script(start({ name: "Fix login", task: "Do it." })), "Started.", "It is done.");
	await say(w, w.session, "Fix the login. Always propose first.");
	await talkWith(w, w.session, "It is done.");
};

afterEach(async () => {
	model.close();
	await endWorld(w);
});

it("keeps what people want, and adds the threads as they stand", async () => {
	await begin();
	await compact(w, w.session, "the login");
	const [request = ""] = asked;
	assert.match(request, /Fix the login\. Always propose first\./);
	assert.match(request, /what matters: the login/);
	const talk = await talkWith(w, w.session, "<threads-then>");
	assert.match(talk, /Always propose first\.\n\n<threads-then>[\s\S]*- "Fix login" \(\S+\): idle\. Task: Do it\./);

	// The next summary folds this one in, without its old list of threads.
	model.next("c", "It is Tuesday.", "Fine.");
	await say(w, w.session, "What day is it?");
	await talkWith(w, w.session, "It is Tuesday.");
	await compact(w, w.session);
	assert.match(asked[1] ?? "", /\[Earlier summary\][\s\S]*Always propose first\./);
	assert.doesNotMatch(asked[1] ?? "", /threads-then/);
	assert.deepEqual(w.server.errors, []);
});

it("leaves the summary to Roam when its own comes to nothing", async () => {
	summary = "";
	await begin();
	await compact(w, w.session);
	assert.match(await talkWith(w, w.session, "Roam's own words."), /was compacted into/);
});

it("starts at 400,000 tokens on a model that holds more, and not before", async () => {
	await begin("million-1");
	model.holds(380_000);
	model.next("c", "Read.", "Still short.", "Long now.", "Go on.", "Yes.");
	await say(w, w.session, `Read this. ${"word ".repeat(17_000)}`);
	await talkWith(w, w.session, "Read.");
	await say(w, w.session, "And?");
	await talkWith(w, w.session, "Still short.");
	assert.equal(asked.length, 0);
	model.holds(410_000);
	await say(w, w.session, "And now?");
	await talkWith(w, w.session, "Long now.");
	assert.equal(asked.length, 0);
	await say(w, w.session, "On.");
	await talkWith(w, w.session, "<threads-then>");
	assert.equal(asked.length, 1);
	assert.deepEqual(w.server.errors, []);
});
