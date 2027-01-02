import assert from "node:assert/strict";
import { it } from "node:test";
import type { Rest } from "../contract.ts";
import { type Answering, breaksAfter, fails, HEAVY, type World, world } from "./world.ts";

const DAILY = "Daily spending limit reached (€50.00 of €50.00). The limit resets at 00:00 UTC.";

it("goes on with the next provider when one fails, and rests the first as its answer and settings say", async (t) => {
	const w = await world(t);
	const { provider } = w.first;
	const session = await w.session();
	await w.gatewayAs(async (ref, ctx) => ref.setProvider({ provider, resets: "utc-month" }, ctx));

	const now = new Date();
	const tomorrow = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1);
	const nextMonth = Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1);

	const expects = async (answer: Answering, until: number | { readonly minutes: number }, said: RegExp) => {
		w.first.answer = answer;
		const { text, model, error } = await session.ask("Hi");
		assert.deepEqual([text, model, error], ["second here", "second-large", undefined]);
		const [rest] = await restsOf(w);
		assert.equal(rest?.provider, provider);
		assert.match(rest.reason, said);

		if (typeof until === "number") {
			assert.deepEqual([rest.cause, rest.until], ["limit", until]);
		} else {
			assert.deepEqual([rest.cause, Math.round((rest.until - Date.now()) / 60_000)], ["transient", until.minutes]);
		}

		await w.gatewayAs(async (ref, ctx) => ref.wake({ provider }, ctx));
	};

	await expects(fails(402, "You have used all your credits"), nextMonth, /^You have used all your credits$/);
	await expects(fails(402, DAILY), tomorrow, /^Daily/);
	await expects(fails(400, "Your credit balance is too low. Please go to Plans & Billing."), nextMonth, /too low/);
	await expects(fails(400, "You have reached your specified API usage limits."), nextMonth, /usage limits/);

	await expects(
		fails(401, "Wrong key: key-of-first"),
		{ minutes: 60 },
		/sign-in was refused\. Wrong key: \[redacted]$/,
	);

	await expects(fails(429, "Slow down", { "retry-after": "600" }), { minutes: 10 }, /Slow down/);
	await expects(fails(500, "Internal error"), { minutes: 1 }, /Internal error/);
});

it("leaves a resting provider alone in every session, and still tries it when no other can answer", async (t) => {
	const w = await world(t);
	await w.gatewayAs(async (ref, ctx) => ref.rest({ provider: w.first.provider }, ctx));
	assert.equal((await (await w.session()).ask("Hi")).text, "second here");
	assert.deepEqual(w.first.asked, []);

	w.second.answer = fails(402, "No credits");
	const answer = await (await w.session()).ask("Hi");
	assert.deepEqual([answer.text, w.second.asked.length], ["first here", 2]);
});

it("leaves a refused request with the provider that refused it, awake", async (t) => {
	const w = await world(t);
	w.first.answer = fails(400, "messages: must not be empty");
	const answer = await (await w.session()).ask("Hi");

	assert.equal(answer.stopReason, "error");
	assert.match(answer.error ?? "", /must not be empty/);
	assert.deepEqual([w.second.asked, await restsOf(w)], [[], []]);
});

it("ends an answer that broke off where it stopped, and Roam's retry goes to the next provider", async (t) => {
	const w = await world(t);
	w.first.answer = breaksAfter("Half an ans");
	const answer = await (await w.session()).ask("Hi");

	assert.deepEqual([answer.text, answer.model, answer.stopReason], ["Half an ans", "first-large", "error"]);
	assert.equal((await restsOf(w))[0]?.provider, w.first.provider);
	await w.second.request;
});

it("ends on the last provider's own error once none can answer, without its key", async (t) => {
	const w = await world(t);
	w.first.answer = fails(402, "No credits");
	w.second.answer = fails(402, "Quota used up for key-of-second");
	const answer = await (await w.session()).ask("Hi");

	assert.equal(answer.stopReason, "error");
	assert.match(answer.error ?? "", /Quota used up for \[redacted\]/);
});

it("uses a reserve provider only while it is pinned, and then before all others", async (t) => {
	const w = await world(t);
	const { provider } = w.first;
	await w.gatewayAs(async (ref, ctx) => ref.setProvider({ provider, reserve: true }, ctx));
	w.second.answer = fails(402, "No credits");
	const session = await w.session();
	assert.equal((await session.ask("Hi")).stopReason, "error");
	assert.deepEqual(w.first.asked, []);

	await w.gatewayAs(async (ref, ctx) => ref.pin({ provider }, ctx));
	assert.equal((await session.ask("Hi")).text, "first here");
	assert.equal(w.second.asked.length, 1);
});

it("follows a changed order and model on the next message of a running session, and a deleted provider", async (t) => {
	const w = await world(t);
	const session = await w.session();
	const answer = await session.ask("Hi");
	assert.deepEqual([answer.text, answer.model, w.second.asked], ["first here", "first-large", []]);

	await w.gatewayAs(async (ref, ctx) => {
		await ref.setModel({ alias: HEAVY, provider: w.second.provider, model: w.second.small }, ctx);
		await ref.setProvider({ provider: w.second.provider, position: 0 }, ctx);
	});

	assert.equal((await session.ask("Hi")).model, "second-small");

	await w.remove(w.second.provider);
	assert.equal((await session.ask("Hi")).model, "first-large");
});

const restsOf = async (w: World): Promise<readonly Rest[]> =>
	w.gatewayAs(async (ref) => Promise.resolve(ref.resting.value));
