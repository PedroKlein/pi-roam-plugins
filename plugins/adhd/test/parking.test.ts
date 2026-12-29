// The sessions a focus parks: one note each, which outlives the focus until its person takes the session back.
import assert from "node:assert/strict";
import { afterEach, beforeEach, it } from "node:test";
import { fileURLToPath } from "node:url";
import { type Ctx, BACKGROUND_CONTEXT as context, epochNow, sessionOf, until } from "@earendil-works/pi-roam/v1";
import { ids, owner, type PagePerson, person, type TestServer, testServer } from "@earendil-works/pi-roam/v1/testing";
import { Parking } from "../contract.ts";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const CHECKOUT = { session: sessionOf(ids.workspace("checkout")), name: "Checkout redesign" };
const BACKUPS = { session: sessionOf(ids.workspace("backups")), name: "Backup job" };
const STANDING = { wanted: "A checkout on one page.", stands: "Done, 18 tests pass." };

let t: TestServer;
let ana: PagePerson;

beforeEach(async () => {
	t = await testServer({ plugins: [ROOT], bases: "installed" }, context);
	ana = await owner(t, context);
});

afterEach(async () => t.close(context));

it("parks sessions without a note, then takes what a model and the person say of one", async () => {
	await as(ana, async (parking, ctx) => parking.park({ sessions: [CHECKOUT, BACKUPS] }, ctx));

	assert.deepEqual(
		(await list(ana)).map(({ name, standing, words }) => [name, standing, words]),
		[
			["Checkout redesign", null, ""],
			["Backup job", null, ""],
		],
	);

	const { session } = CHECKOUT;
	await as(ana, async (parking, ctx) => parking.tell({ session, standing: STANDING, upTo: epochNow() }, ctx));
	await as(ana, async (parking, ctx) => parking.say({ session, words: "Tell Rui when it is live." }, ctx));

	const [checkout, backups] = await list(ana);
	assert.deepEqual(checkout?.standing, STANDING);
	assert.equal(checkout.words, "Tell Rui when it is live.");
	assert.equal(backups?.standing, null);
});

it("keeps the note of a session that is parked again, by its name now", async () => {
	const { session } = CHECKOUT;
	await as(ana, async (parking, ctx) => parking.park({ sessions: [CHECKOUT] }, ctx));
	await as(ana, async (parking, ctx) => parking.say({ session, words: "Tell Rui." }, ctx));
	await as(ana, async (parking, ctx) => parking.park({ sessions: [{ ...CHECKOUT, name: "Checkout" }] }, ctx));

	const [parked, ...more] = await list(ana);
	assert.deepEqual(more, []);
	assert.equal(parked?.name, "Checkout");
	assert.equal(parked.words, "Tell Rui.");
});

it("says nothing of a session that isn't parked", async () => {
	const { session } = CHECKOUT;
	await as(ana, async (parking, ctx) => parking.tell({ session, standing: STANDING, upTo: epochNow() }, ctx));
	await as(ana, async (parking, ctx) => parking.say({ session, words: "Tell Rui." }, ctx));
	assert.deepEqual(await list(ana), []);
});

it("is its person's own, and gives back what they take", async () => {
	const ben = await person(t, { name: "Ben", in: [] }, context);
	await as(ana, async (parking, ctx) => parking.park({ sessions: [CHECKOUT, BACKUPS] }, ctx));
	await as(ben, async (parking, ctx) => parking.take({ sessions: [CHECKOUT.session] }, ctx));

	assert.deepEqual(await list(ben), []);
	assert.equal((await list(ana)).length, 2);

	await as(ana, async (parking, ctx) => parking.take({ sessions: [CHECKOUT.session] }, ctx));

	assert.deepEqual(
		(await list(ana)).map(({ name }) => name),
		["Backup job"],
	);
});

async function as<T>(who: PagePerson, act: (parking: Awaited<ReturnType<typeof held>>, ctx: Ctx) => Promise<T>) {
	return (await t.client(who, context)).root(async (ctx) => act(await held(ctx), ctx), context);
}

async function held(ctx: Ctx) {
	return ctx.get(Parking, {});
}

async function list(who: PagePerson) {
	return as(who, async ({ parked }, ctx) => [...(await until(parked, () => true, ctx))]);
}
