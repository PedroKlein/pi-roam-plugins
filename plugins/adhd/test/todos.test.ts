// The todo lists on the server: one a person, across sessions, with at most one being done now.
import assert from "node:assert/strict";
import { afterEach, beforeEach, it } from "node:test";
import { fileURLToPath } from "node:url";
import { type Ctx, BACKGROUND_CONTEXT as context, sessionOf, until } from "@earendil-works/pi-roam/v1";
import { ids, owner, type PagePerson, person, type TestServer, testServer } from "@earendil-works/pi-roam/v1/testing";
import { Todos } from "../contract.ts";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const LOGIN = { session: sessionOf(ids.workspace("login")), name: "Login sessions" };

let t: TestServer;
let ana: PagePerson;

beforeEach(async () => {
	t = await testServer({ plugins: [ROOT], bases: "installed" }, context);
	ana = await owner(t, context);
});

afterEach(async () => t.close(context));

it("keeps todos with the session they came from, and adds one id once", async () => {
	await as(ana, async (todos, ctx) => todos.add({ id: "deploy", text: "Update the deploy notes", from: LOGIN }, ctx));
	await as(ana, async (todos, ctx) => todos.add({ id: "deploy", text: "Again", from: null }, ctx));
	await as(ana, async (todos, ctx) => todos.add({ id: "cert", text: "Renew the certificate", from: null }, ctx));

	const kept = await list(ana);
	assert.equal(kept.length, 2);
	assert.deepEqual(kept.find(({ id }) => id === "deploy")?.from, LOGIN);
	assert.equal(kept.find(({ id }) => id === "deploy")?.text, "Update the deploy notes");
});

it("has one now, which finishing clears", async () => {
	await add(ana, "deploy", "cert");
	await as(ana, async (todos, ctx) => todos.focus({ id: "deploy" }, ctx));
	await as(ana, async (todos, ctx) => todos.focus({ id: "cert" }, ctx));
	assert.deepEqual(await now(ana), ["cert"]);

	await as(ana, async (todos, ctx) => todos.finish({ id: "cert", done: true }, ctx));
	assert.deepEqual(await now(ana), []);
	assert.deepEqual(await open(ana), ["deploy"]);

	await as(ana, async (todos, ctx) => todos.finish({ id: "cert", done: false }, ctx));
	assert.deepEqual(await open(ana), ["cert", "deploy"]);
});

it("are their person's own", async () => {
	const ben = await person(t, { name: "Ben", in: [] }, context);
	await add(ana, "deploy");
	await as(ben, async (todos, ctx) => todos.remove({ id: "deploy" }, ctx));

	assert.deepEqual(await list(ben), []);
	assert.deepEqual(await open(ana), ["deploy"]);
	await as(ana, async (todos, ctx) => todos.remove({ id: "deploy" }, ctx));
	assert.deepEqual(await list(ana), []);
});

async function as<T>(who: PagePerson, act: (todos: Awaited<ReturnType<typeof held>>, ctx: Ctx) => Promise<T>) {
	return (await t.client(who, context)).root(async (ctx) => act(await held(ctx), ctx), context);
}

async function held(ctx: Ctx) {
	return ctx.get(Todos, {});
}

async function add(who: PagePerson, ...texts: readonly string[]) {
	for (const text of texts) {
		await as(who, async (todos, ctx) => todos.add({ id: text, text, from: null }, ctx));
	}
}

async function list(who: PagePerson) {
	return as(who, async ({ todos }, ctx) => [...(await until(todos, () => true, ctx))]);
}

async function open(who: PagePerson) {
	return (await list(who)).flatMap(({ id, doneAt }) => (doneAt === null ? [id] : [])).sort();
}

async function now(who: PagePerson) {
	return (await list(who)).flatMap((todo) => (todo.now ? [todo.id] : []));
}
