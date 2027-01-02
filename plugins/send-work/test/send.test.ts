import assert from "node:assert/strict";
import { join } from "node:path";
import { after, before, describe, it } from "node:test";
import { sessionOf } from "@earendil-works/pi-roam/v1";
import {
	answerIn,
	atDesk,
	folderOfSession,
	isUnread,
	must,
	newWorld,
	send,
	sessionsIn,
	settled,
	type World,
} from "./world.ts";

describe("sending work", () => {
	let w: World;

	before(async () => {
		w = await newWorld();
	});

	after(async () => w.close());

	it("goes to the place whose repo it names, without asking a model", async () => {
		const sent = await send(w, "Fix the build of my-tools");

		assert.equal(sent.problem, "");
		assert.equal(sent.state, "sent");
		assert.deepEqual(sent.to?.to, { kind: "place", workspace: w.setup, repo: "github.com/ada/my-tools" });
		assert.deepEqual(sent.to.reason, { kind: "named", name: "my-tools" });
		assert.equal(w.asked, 0);
		assert.ok((await sessionsIn(w, w.setup)).some((each) => sessionOf(each) === sent.session));
		assert.equal(await answerIn(w, must(sent.session)), "It is done.");
		assert.equal(await isUnread(w, w.setup, must(sent.session)), true);
	});

	it("goes where the model is sure of", async () => {
		w.finds = (asked) => ({
			place: asked.indexOf("My setup") < asked.indexOf("Shop") ? 2 : 1,
			sure: true,
			why: "It is about checkout",
		});

		const sent = await send(w, "The checkout is slow");

		assert.equal(sent.problem, "");
		assert.deepEqual(sent.to?.to, { kind: "place", workspace: w.shop, repo: "" });
		assert.deepEqual(sent.to.reason, { kind: "words", words: "It is about checkout" });
	});

	it("asks when the model is not sure, and goes where the person says", async () => {
		w.finds = () => ({ place: 1, sure: false, why: "a", other: 2, otherWhy: "b" });
		const asks = await send(w, "Update the readme");
		const earlier = await sessionsIn(w, w.shop);

		assert.equal(asks.state, "asks");
		assert.equal(asks.session, null);

		assert.deepEqual(
			asks.options.map(({ name }) => name),
			["My setup", "Shop"],
		);

		await atDesk(w, async (desk, ctx) =>
			desk.move({ id: asks.id, to: { kind: "place", workspace: w.shop, repo: "" } }, ctx),
		);

		assert.equal((await settled(w, asks.id)).state, "sent");
		assert.equal((await sessionsIn(w, w.shop)).length, earlier.length + 1);
	});

	it("asks, and says why, when the model's answer can't be read", async () => {
		w.finds = () => "I would rather not say.";
		const asks = await send(w, "Do something");

		assert.equal(asks.state, "asks");
		assert.deepEqual(asks.options, []);
	});

	it("takes a session back with its words", async () => {
		const sent = await send(w, "Oops, my-tools");
		const text = await atDesk(w, async (desk, ctx) => desk.undo({ id: sent.id }, ctx));

		assert.equal(text, "Oops, my-tools");
		assert.ok(!(await sessionsIn(w, w.setup)).some((each) => sessionOf(each) === sent.session));
	});

	it("starts a temporary session, and keeps it by moving it to a place", async () => {
		const sent = await send(w, "What is a monad?", { kind: "temporary" });

		assert.equal(sent.problem, "");
		assert.equal(await answerIn(w, must(sent.session)), "It is done.");

		await atDesk(w, async (desk, ctx) =>
			desk.move({ id: sent.id, to: { kind: "place", workspace: w.setup, repo: "" } }, ctx),
		);

		assert.ok((await sessionsIn(w, w.setup)).some((each) => sessionOf(each) === sent.session));
		assert.equal(await folderOfSession(w, must(sent.session)), join(w.folder, "My setup"));
	});

	it("moves work on a repo to where the new place works, not only its chat", async () => {
		const { session, id } = await send(w, "Fix the build of my-tools");
		assert.equal(await folderOfSession(w, must(session)), join(w.folder, "my-tools"));

		await atDesk(w, async (desk, ctx) => desk.move({ id, to: { kind: "place", workspace: w.shop, repo: "" } }, ctx));

		assert.equal(await folderOfSession(w, must(session)), join(w.folder, "Shop"));
	});

	it("goes on in a session that is open", async () => {
		const first = await send(w, "First, my-tools");
		const next = await send(w, "And then this", { kind: "session", session: must(first.session) });

		assert.equal(next.session, first.session);

		await assert.rejects(
			atDesk(w, async (desk, ctx) => desk.move({ id: next.id, to: { kind: "temporary" } }, ctx)),
			/Only a session/,
		);
	});

	it("lists the places with their repos, and the open sessions, without its own", async () => {
		const places = await atDesk(w, async (desk, ctx) => desk.places({}, ctx));

		assert.deepEqual(
			places
				.filter(({ to }) => to.kind === "place")
				.map(({ name, to }) => [name, to.kind === "place" ? to.repo : ""]),
			[
				["My setup", ""],
				["My setup", "github.com/ada/my-tools"],
				["Shop", ""],
				["Shop", "github.com/northwind/storefront"],
			],
		);

		assert.ok(places.some(({ to }) => to.kind === "session"));
		assert.ok(!places.some(({ name }) => name === "Finding the place" || name === "Temporary"));
	});
});
