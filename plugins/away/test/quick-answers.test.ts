// Which requests an alert can answer with a button, and with what.
import assert from "node:assert/strict";
import { it } from "node:test";
import { quickAnswers } from "../src/quick-answers.ts";

const STORE = {
	label: "Store",
	prompt: "Where should sessions live?",
	type: "single",
	context: "About 40 requests a second.",
	options: [
		{ label: "Postgres", description: "One more table.", recommended: true },
		{ label: "Redis", description: "One more service." },
	],
};

const form = (...questions: readonly object[]) =>
	quickAnswers("pedroklein.ask.questions", { questions, meanwhile: "I write the tests", conversation: "1" });

it("answers an Ask form of one plain choice", () => {
	assert.deepEqual(form(STORE), [
		{ label: "Postgres", answer: { answers: [{ picked: ["Postgres"] }] } },
		{ label: "Redis", answer: { answers: [{ picked: ["Redis"] }] } },
	]);
});

it("leaves the rest to their form", () => {
	assert.deepEqual(form(STORE, STORE), []);
	assert.deepEqual(form({ ...STORE, type: "multi" }), []);
	assert.deepEqual(form({ label: "Name", prompt: "Its name?", type: "text" }), []);
	assert.deepEqual(form({ ...STORE, options: ["1", "2", "3", "4"].map((label) => ({ label })) }), []);

	assert.deepEqual(
		form({ ...STORE, options: [{ label: "Postgres, in the database we run" }, { label: "Redis" }] }),
		[],
	);

	assert.deepEqual(quickAnswers("pi.providers.sign-in", { question: "Yes?", choices: ["Yes", "No"] }), []);
});
