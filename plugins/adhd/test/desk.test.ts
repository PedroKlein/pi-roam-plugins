// The desks on the server: one a person, across sessions, with at most one thing being done now.
import assert from "node:assert/strict";
import { afterEach, beforeEach, it } from "node:test";
import { fileURLToPath } from "node:url";
import { type Ctx, BACKGROUND_CONTEXT as context, sessionOf, until } from "@earendil-works/pi-roam/v1";
import { ids, owner, type PagePerson, person, type TestServer, testServer } from "@earendil-works/pi-roam/v1/testing";
import { Desk } from "../contract.ts";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const LOGIN = { session: sessionOf(ids.workspace("login")), name: "Login sessions", place: "Shop" };

let t: TestServer;
let ana: PagePerson;

beforeEach(async () => {
	t = await testServer({ plugins: [ROOT], bases: "installed" }, context);
	ana = await owner(t, context);
});

afterEach(async () => t.close(context));

it("keeps things with the session they came from, and one id once", async () => {
	const deploy = { id: "deploy", drawer: "message", from: LOGIN } as const;
	await as(ana, async (desk, ctx) => desk.keep({ ...deploy, parts: ["Update the deploy notes"] }, ctx));
	await as(ana, async (desk, ctx) => desk.keep({ ...deploy, parts: ["Again"] }, ctx));

	const [kept, ...more] = await list(ana);
	assert.deepEqual(more, []);
	assert.deepEqual(kept?.from, LOGIN);
	assert.deepEqual(kept.parts, ["Update the deploy notes"]);
});

it("moves a thing with its day, but to a session only what came from one", async () => {
	await todo(ana, "cert");
	await as(ana, async (desk, ctx) => desk.move({ id: "cert", drawer: "todo", day: "2026-02-02" }, ctx));
	assert.equal((await list(ana))[0]?.day, "2026-02-02");

	await as(ana, async (desk, ctx) => desk.move({ id: "cert", drawer: "remember", day: null }, ctx));
	assert.equal((await list(ana))[0]?.day, null);
	assert.equal((await list(ana))[0]?.drawer, "remember");

	await assert.rejects(
		as(ana, async (desk, ctx) => desk.move({ id: "cert", drawer: "message", day: null }, ctx)),
		/came from no session/,
	);
});

it("has one now, which finishing clears", async () => {
	await todo(ana, "deploy", "cert");
	await as(ana, async (desk, ctx) => desk.focus({ id: "deploy" }, ctx));
	await as(ana, async (desk, ctx) => desk.focus({ id: "cert" }, ctx));
	assert.deepEqual(await now(ana), ["cert"]);

	await as(ana, async (desk, ctx) => desk.finish({ id: "cert", done: true }, ctx));
	assert.deepEqual(await now(ana), []);
	assert.deepEqual(await open(ana), ["deploy"]);

	await as(ana, async (desk, ctx) => desk.finish({ id: "cert", done: false }, ctx));
	assert.deepEqual(await open(ana), ["cert", "deploy"]);
});

it("keeps the steps of a todo", async () => {
	const steps = [
		{ id: "format", text: "Format the disk", done: true },
		{ id: "copy", text: "Copy last month", done: false },
	];

	await todo(ana, "backups");
	await as(ana, async (desk, ctx) => desk.plan({ id: "backups", steps }, ctx));
	assert.deepEqual((await list(ana))[0]?.steps, steps);
});

it("is its person's own", async () => {
	const ben = await person(t, { name: "Ben", in: [] }, context);
	await todo(ana, "deploy");
	await as(ben, async (desk, ctx) => desk.remove({ id: "deploy" }, ctx));

	assert.deepEqual(await list(ben), []);
	assert.deepEqual(await open(ana), ["deploy"]);
	await as(ana, async (desk, ctx) => desk.remove({ id: "deploy" }, ctx));
	assert.deepEqual(await list(ana), []);
});

async function as<T>(who: PagePerson, act: (desk: Awaited<ReturnType<typeof held>>, ctx: Ctx) => Promise<T>) {
	return (await t.client(who, context)).root(async (ctx) => act(await held(ctx), ctx), context);
}

async function held(ctx: Ctx) {
	return ctx.get(Desk, {});
}

async function todo(who: PagePerson, ...texts: readonly string[]) {
	for (const text of texts) {
		await as(who, async (desk, ctx) => desk.keep({ id: text, drawer: "todo", parts: [text], from: null }, ctx));
	}
}

async function list(who: PagePerson) {
	return as(who, async ({ kept }, ctx) => [...(await until(kept, () => true, ctx))]);
}

async function open(who: PagePerson) {
	return (await list(who)).flatMap(({ id, doneAt }) => (doneAt === null ? [id] : [])).sort();
}

async function now(who: PagePerson) {
	return (await list(who)).flatMap((kept) => (kept.now ? [kept.id] : []));
}
