import assert from "node:assert/strict";
import { it } from "node:test";
import type { Rest } from "../contract.ts";
import { breaksAfter, fails, HEAVY, type World, world } from "./world.ts";

it("runs an alias on its first provider's model", async (t) => {
	const w = await world(t);
	const answer = await (await w.session()).ask("Hi");

	assert.deepEqual([answer.text, answer.model], ["first here", "first-large"]);
	assert.deepEqual(w.second.asked, []);
});

it("moves a request that hits a limit to the next provider, and rests the first for every session", async (t) => {
	const w = await world(t);
	w.first.answer = fails(402, "You have used all your credits");
	const answer = await (await w.session()).ask("Hi");

	assert.deepEqual([answer.text, answer.model, answer.error], ["second here", "second-large", undefined]);

	assert.deepEqual(await w.gatewayAs(async (ref) => Promise.resolve(ref.resting.value.map(whyOf))), [
		[w.first.provider, "limit", "You have used all your credits"],
	]);

	await (await w.session()).ask("Hi again");
	assert.equal(w.first.asked.length, 1);
	assert.equal(w.second.asked.length, 2);
});

it("rests a provider until the period its limit names resets, over its setting", async (t) => {
	const w = await world(t);

	w.first.answer = fails(
		402,
		"Daily spending limit reached (€50.00 of €50.00). You can send new requests after the limit resets at 00:00 UTC.",
	);

	w.second.answer = fails(402, "Monthly spending limit reached (€500.00 of €500.00).");
	await (await w.session()).ask("Hi");
	const rests = await restsOf(w);
	const now = new Date();
	const [year, month, day] = [now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()];

	assert.deepEqual(
		[rests.get(w.first.provider), rests.get(w.second.provider)],
		[Date.UTC(year, month, day + 1), Date.UTC(year, month + 1)],
	);
});

it("rests a provider as long as its answer asks, and only a minute when it doesn't say", async (t) => {
	const w = await world(t);
	w.first.answer = fails(429, "Slow down", { "retry-after": "600" });
	w.second.answer = fails(500, "Internal error");
	const before = Date.now();
	const answer = await (await w.session()).ask("Hi");
	assert.equal(answer.stopReason, "error");
	const rests = await restsOf(w);
	const wait = (at: number | undefined) => Math.round(((at ?? 0) - before) / 60_000);

	assert.deepEqual([wait(rests.get(w.first.provider)), wait(rests.get(w.second.provider))], [10, 1]);
});

it("goes on with the next provider when a key is refused, and says so for an hour", async (t) => {
	const w = await world(t);
	w.first.answer = fails(401, "Incorrect API key provided: key-of-first");
	const before = Date.now();
	const answer = await (await w.session()).ask("Hi");
	assert.deepEqual([answer.text, answer.error], ["second here", undefined]);

	const [rest] = await w.gatewayAs(async (ref) => Promise.resolve(ref.resting.value));
	assert.equal(rest?.provider, w.first.provider);
	assert.equal(rest.reason, "its key or sign-in was refused. Incorrect API key provided: [redacted]");
	assert.equal(Math.round((rest.until - before) / 60_000), 60);
});

it("knows a used-up balance and a spending limit sent as 400", async (t) => {
	const w = await world(t);
	w.first.answer = fails(400, "Your credit balance is too low. Please go to Plans & Billing to purchase credits.");
	w.second.answer = fails(
		400,
		"You have reached your specified API usage limits. You will regain access on 2027-02-01.",
	);
	await (await w.session()).ask("Hi");

	assert.deepEqual(await w.gatewayAs(async (ref) => Promise.resolve(ref.resting.value.map(({ cause }) => cause))), [
		"limit",
		"limit",
	]);
});

it("leaves a refused request with the provider that refused it, awake", async (t) => {
	const w = await world(t);
	w.first.answer = fails(400, "messages: must not be empty");
	const answer = await (await w.session()).ask("Hi");

	assert.equal(answer.stopReason, "error");
	assert.match(answer.error ?? "", /must not be empty/);
	assert.deepEqual([w.second.asked, (await restsOf(w)).size], [[], 0]);
});

it("ends an answer that broke off where it stopped, and Roam's retry goes to the next provider", async (t) => {
	const w = await world(t);
	w.first.answer = breaksAfter("Half an ans");
	const answer = await (await w.session()).ask("Hi");

	assert.deepEqual([answer.text, answer.model, answer.stopReason], ["Half an ans", "first-large", "error"]);
	assert.ok((await restsOf(w)).has(w.first.provider));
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

it("still tries a resting provider when no other can answer", async (t) => {
	const w = await world(t);
	w.second.answer = fails(402, "No credits");
	await w.gatewayAs(async (ref, ctx) => ref.rest({ provider: w.first.provider }, ctx));
	const answer = await (await w.session()).ask("Hi");

	assert.deepEqual([answer.text, w.second.asked.length], ["first here", 1]);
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

it("follows a changed order and model on the next message of a running session", async (t) => {
	const w = await world(t);
	const session = await w.session();
	await session.ask("Hi");

	await w.gatewayAs(async (ref, ctx) => {
		await ref.setModel({ alias: HEAVY, provider: w.second.provider, model: w.second.small }, ctx);
		await ref.setProvider({ provider: w.second.provider, position: 0 }, ctx);
	});

	assert.equal((await session.ask("Hi")).model, "second-small");
});

it("goes on with the next provider once one is deleted", async (t) => {
	const w = await world(t);
	await w.remove(w.first.provider);

	assert.equal((await (await w.session()).ask("Hi")).text, "second here");
});

const whyOf = ({ provider, cause, reason }: Rest) => [provider, cause, reason];

async function restsOf(w: World): Promise<Map<string, number>> {
	return w.gatewayAs(async (ref) =>
		Promise.resolve(new Map(ref.resting.value.map(({ provider, until }) => [provider, until]))),
	);
}
