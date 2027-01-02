// What happens in Roam and starts a routine: an agent that finishes, a session that fails, another routine that ends.
import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, it } from "node:test";
import { BACKGROUND_CONTEXT as context, type WorkspaceId, withTicks } from "@earendil-works/pi-roam/v1";
import { callAnswer, person } from "@earendil-works/pi-roam/v1/testing";
import { type Happening, RoamEvent } from "../contract.ts";
import {
	as,
	chat,
	draftIn,
	endWorld,
	held,
	must,
	newWorld,
	runEnds,
	runsWhen,
	save,
	statusWhen,
	talkWith,
	type World,
} from "./world.ts";

let w: World | undefined;
let http: Server | undefined;

afterEach(async () => {
	http?.close();
	http = undefined;

	if (w !== undefined) {
		await endWorld(w);
		w = undefined;
	}
});

const DONE = { kind: "session", is: "done" } as const;

/** A routine that starts when `on` happens, once it has looked around for the first time. */
async function waitingFor(world: World, on: Happening, name = "Follow up"): Promise<WorkspaceId> {
	const routine = await save(world, "on", draftIn(world, { name, starts: [on] }));
	await statusWhen(world, routine, ({ starts }) => starts.length === 1);
	await aLook();

	return routine;
}

/** Longer than from one look of an event to the next. */
const aLook = async (): Promise<unknown> =>
	new Promise((done) => {
		setTimeout(done, 7000);
	});

it("starts when an agent has answered, is told what it said, and never by its own runs", async () => {
	w = await newWorld(["The build is green."]);
	const early = await chat(w);
	await talkWith(w, early, "green");
	const routine = await waitingFor(w, DONE);
	assert.deepEqual(await runsWhen(w, routine, () => true), []);

	const session = await chat(w);
	const run = await runEnds(w, routine);
	assert.deepEqual({ state: run.state, why: run.why }, { state: "done", why: '"Chat" has answered' });
	const told = await talkWith(w, must(run.session), "Its session is");
	assert.match(told, new RegExp(`Its session is ${session}\\. It said:\\s+The build is green\\.`));

	await aLook();
	assert.equal((await runsWhen(w, routine, () => true)).length, 1);
	assert.deepEqual(w.server.errors, []);
});

it("doesn't start by a private session, which not everyone here may read", async () => {
	w = await newWorld(["A secret."]);
	const routine = await waitingFor(w, DONE);
	await talkWith(w, await chat(w, w.owner, false), "secret");
	await aLook();
	assert.deepEqual(await runsWhen(w, routine, () => true), []);
});

it("starts when an agent waits for a person", async () => {
	w = await newWorld([
		callAnswer("codemode", {
			code: 'await tools.pi__things__workspace__ask({ question: "Which branch?", why: "" }); return "asked";',
		}),
		"Bye.",
	]);

	const routine = await waitingFor(w, { kind: "session", is: "asks" });
	await chat(w);
	const [run] = await runsWhen(w, routine, ({ length }) => length > 0);
	assert.equal(run?.why, '"Chat" waits for a person');
	await aLook();
	assert.equal((await runsWhen(w, routine, () => true)).length, 1);
});

it("starts when a session fails", async () => {
	http = createServer((request, response) => {
		request.resume();
		response.writeHead(400, { "content-type": "application/json" });
		response.end(JSON.stringify({ error: { message: "No such model" } }));
	});

	http.listen(0, "127.0.0.1");
	await once(http, "listening");
	w = await newWorld([], `http://127.0.0.1:${String((http.address() as AddressInfo).port)}`);
	const routine = await waitingFor(w, { kind: "session", is: "failed" });
	await chat(w);
	const [run] = await runsWhen(w, routine, ({ length }) => length > 0);
	assert.equal(run?.why, '"Chat" failed');
});

it("starts when another routine ends the way it waits for, under that routine's name", async () => {
	w = await newWorld(["Two links are dead."]);
	const first = await save(w, "on", draftIn(w, { name: "Link check" }));
	const after = await waitingFor(w, { kind: "routine", routine: first, is: "done" });
	const failed = await waitingFor(w, { kind: "routine", routine: first, is: "failed" }, "On failure");
	const { starts } = await statusWhen(w, after, ({ starts: [start] }) => start?.label.includes("Link check") === true);
	assert.equal(starts[0]?.label, "When Link check ends well");

	await save(w, "once", draftIn(w, { name: "Link check", routine: first }));
	await runEnds(w, first);
	const run = await runEnds(w, after);
	assert.equal(run.why, '"Link check" ended');
	assert.match(await talkWith(w, must(run.session), "The routine"), /The routine "Link check" ended: done/);
	assert.deepEqual(await runsWhen(w, failed, () => true), []);
});

it("refuses routines that would start each other for ever, by any of their starts", async () => {
	w = await newWorld();
	const world = w;
	const first = await save(world, "on", draftIn(world, { name: "First" }));

	const second = await save(
		world,
		"on",
		draftIn(world, { name: "Second", starts: [DONE, { kind: "routine", routine: first, is: "ended" }] }),
	);

	for (const other of [first, second]) {
		await assert.rejects(
			save(
				world,
				"on",
				draftIn(world, {
					name: "First",
					routine: first,
					starts: [{ kind: "routine", routine: other, is: "ended" }],
				}),
			),
			/start each other for ever/,
		);
	}
});

it("lets only the clock have it look around", async () => {
	w = await newWorld();
	const world = w;
	const routine = await save(world, "on", draftIn(world, { starts: [DONE] }));
	const ana = await person(world.server, { name: "Ana", in: [world.place], role: "admin" }, context);

	await assert.rejects(
		as(world, ana, async (ctx) => withTicks(await held(RoamEvent, routine, ctx), "serve")?.step({}, ctx)),
		/Only the plugin's own clock/,
	);
});
