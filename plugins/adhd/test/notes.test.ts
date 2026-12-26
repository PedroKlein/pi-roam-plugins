// Notes on a session's worker: a person's own, kept with the session, and nothing its agent hears of.
import assert from "node:assert/strict";
import { afterEach, beforeEach, it } from "node:test";
import { fileURLToPath } from "node:url";
import {
	type Ctx,
	BACKGROUND_CONTEXT as context,
	type PiRoamPrincipal,
	until,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import {
	owner,
	type PagePerson,
	person,
	TEST_MODEL_PROVIDER,
	type TestHarness,
	type TestServer,
	testHarness,
	testServer,
} from "@earendil-works/pi-roam/v1/testing";
import { fauxAssistantMessage, fauxText, type Message } from "@earendil-works/pi-roam/v1/worker";
import { type Note, Notes } from "../contract.ts";

const ROOT = fileURLToPath(new URL("../", import.meta.url));

let t: TestServer;
let h: TestHarness;
let ana: PagePerson;

beforeEach(async () => {
	t = await testServer({ plugins: [ROOT, TEST_MODEL_PROVIDER], bases: "installed" }, context);
	h = await testHarness(t, { plugins: [ROOT], settings: "agent thing" }, context);
	ana = await owner(t, context);
});

afterEach(async () => {
	try {
		await h.close(context);
	} finally {
		await t.close(context);
	}
});

it("keeps notes in order, turns one into the other kind and removes one", async () => {
	const first = await keep(ana, "pi", "Write ADRs.");
	const second = await keep(ana, "me", "Ask Rui.");

	assert.deepEqual(await mine(ana), [
		["pi", "Write ADRs."],
		["me", "Ask Rui."],
	]);

	await as(ana, async (notes, ctx) => notes.turn({ id: second, whom: "pi" }, ctx));
	await as(ana, async (notes, ctx) => notes.remove({ id: first }, ctx));
	assert.deepEqual(await mine(ana), [["pi", "Ask Rui."]]);
});

it("are their person's own", async () => {
	const ben = await person(t, { name: "Ben", in: [h.workspace] }, context);
	const id = await keep(ana, "me", "Ask Rui.");

	assert.deepEqual(await mine(ben), []);
	await as(ben, async (notes, ctx) => notes.remove({ id }, ctx));
	assert.deepEqual(await mine(ana), [["me", "Ask Rui."]]);
});

it("never reach the agent", async () => {
	await keep(ana, "pi", "Write ADRs.");
	let asked: readonly Message[] = [];

	h.respond([
		({ messages }: { readonly messages: readonly Message[] }) => {
			asked = [...messages];

			return fauxAssistantMessage([fauxText("Done.")]);
		},
	]);

	await h.ask("Go on.", context);
	assert.match(JSON.stringify(asked), /Go on\./);
	assert.doesNotMatch(JSON.stringify(asked), /ADRs/);
});

type Send = NonNullable<ReturnType<typeof sendIn>>;

async function held(ctx: Ctx<PiRoamPrincipal>) {
	return ctx.get(Notes, { session: h.session });
}

function sendIn(notes: Awaited<ReturnType<typeof held>>) {
	return withTicks(notes, "send");
}

async function as<T>(who: PagePerson, fn: (notes: Send, ctx: Ctx<PiRoamPrincipal>) => Promise<T>): Promise<T> {
	return h.host.root(
		async (ctx) => {
			const notes = sendIn(await held(ctx));
			assert.ok(notes);

			return fn(notes, ctx);
		},
		context,
		{ principal: who },
	);
}

async function keep(who: PagePerson, whom: Note["whom"], text: string): Promise<string> {
	return as(who, async (notes, ctx) => (await notes.keep({ whom, parts: [text] }, ctx)).id);
}

async function mine(who: PagePerson) {
	const all = await as(who, async (notes, ctx) => until(notes.notes, () => true, ctx));

	return all.map(({ whom, parts }) => [whom, ...parts]);
}
