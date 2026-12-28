// Which session or place a person means.
import assert from "node:assert/strict";
import { it } from "node:test";
import type { SelectionRow, WorkspaceId } from "@earendil-works/pi-roam/v1";
import { spotsFor, spotsOf, wishIn } from "../src/spots.ts";

const row = (name: string, parent: string) => ({ row: name, name, parent, summary: null }) as unknown as SelectionRow;
const place = (id: string, name: string) => ({ place: id as WorkspaceId, name, above: [] });

const spots = spotsOf(
	[
		row("Move sessions to Postgres", "shop"),
		row("Update the checkout copy", "shop"),
		row("Arrumar a sessão de login", "blog"),
		row("Clean up", "shop"),
		row("Clean up", "blog"),
	],
	[place("shop", "Shop"), place("blog", "My setup / Blog")],
);

const found = (words: string) =>
	spotsFor(words, spots).map(({ name, place: at }) => (at === undefined ? name : `${at}: ${name}`));

it("finds a session or a place by a few of its words", () => {
	assert.deepEqual(found("the postgres session"), ["Shop: Move sessions to Postgres"]);
	assert.deepEqual(found("checkout"), ["Shop: Update the checkout copy"]);
	assert.deepEqual(found("sessao do LOGIN"), ["My setup / Blog: Arrumar a sessão de login"]);
	assert.deepEqual(found("shop"), ["Shop"]);
	assert.deepEqual(found("clean up in the shop"), ["Shop: Clean up"]);
	assert.deepEqual(found("clean up"), ["Shop: Clean up", "My setup / Blog: Clean up"]);
	assert.deepEqual(found("the session"), []);
	assert.deepEqual(found("payment provider"), []);
});

it("knows by itself what somebody wants to see only when every word fits", () => {
	const wish = (text: string) => {
		const wanted = wishIn(text, spots);

		return wanted?.kind === "open" ? wanted.among.map(({ name }) => name) : wanted?.kind;
	};

	assert.deepEqual(wish("Open the Postgres session please"), ["Move sessions to Postgres"]);
	assert.equal(wish("What's waiting for me?"), "waits");
	assert.equal(wish("what waits for me?"), "waits");
	assert.equal(wish("show me a postgres trick"), undefined);
	assert.equal(wish("open the door"), undefined);
	assert.equal(wish("answer the question for me"), "offer");
	assert.equal(wish("please approve it"), "offer");
	assert.equal(wish("delete the postgres session"), "offer");
	assert.equal(wish("stop"), undefined);
	assert.equal(wish("answer me, how is it going?"), undefined);
});
