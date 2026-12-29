// What alerts and what stays quiet, and when the Mac is held awake: a real server with real session workers and the test
// model, no page open, the Mac's own commands faked.
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, it } from "node:test";
import { setTimeout as sleep } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import {
	type Ctx,
	BACKGROUND_CONTEXT as context,
	type FolderPath,
	type JsonValue,
	MyMarks,
	type PiRoamPrincipal,
	type Preference,
	Question,
	RequestInbox,
	type SessionId,
	sessionOf,
	until,
	uuidv7,
	type WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { Project } from "@earendil-works/pi-roam/v1/coding";
import { MyPreferences } from "@earendil-works/pi-roam/v1/preferences";
import { makeWorkspace, raiseAsServer, Things } from "@earendil-works/pi-roam/v1/server";
import { SessionControl, SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import {
	callAnswer,
	ids,
	owner as machineOwner,
	type PagePerson,
	TEST_MODEL_PROVIDER,
	type TestServer,
	testModelProvider,
	testServer,
	within,
} from "@earendil-works/pi-roam/v1/testing";
import {
	AlertText,
	AskAlerts,
	AwakeUntil,
	AwakeWhile,
	Away,
	FOREVER,
	INBOX,
	Looking,
	Muted,
	PausedUntil,
	RunAlerts,
} from "../contract.ts";
import { Focusing, Pacing } from "../src/focusing.ts";
import { type FakeMac, fakeMac } from "./fake-mac.ts";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const ADHD = fileURLToPath(new URL("../../adhd/", import.meta.url));

/** Longer than alerts wait to join, so that one which didn't come won't. */
const QUIET_MS = 5000;

const STEP = callAnswer("codemode", { code: "return 1;" });

/** An answer the test model can't read, so its request fails. */
const BROKEN = STEP.slice(0, -1);

let mac: FakeMac;
let t: TestServer;
let folder: FolderPath;
let owner: PagePerson;
let home: WorkspaceId;

beforeEach(async () => {
	mac = await fakeMac();
	folder = ids.folder(await mkdtemp(join(tmpdir(), "away-e2e-")));
	await start();
});

afterEach(async () => {
	// The server removes its folder on closing, where the helper may still be being built.
	await alertsBecome((state) => state !== "starting");
	await t.close(context);
	await mac.close();
	await rm(folder, { recursive: true, force: true });
});

describe("a request", () => {
	it("alerts with its question, and a button answers it", async () => {
		const session = await sessionWith([]);
		await ask(session, "Run lint too?", ["Yes", "No"]);
		const alert = await alertNumber(1);

		assert.deepEqual(
			{ ...alert, id: "" },
			{
				id: "",
				title: "Sign-in",
				subtitle: "Home",
				body: "Run lint too?",
				sound: true,
				buttons: ["Yes", "No", "Open"],
			},
		);

		await mac.says({ kind: "pressed", id: alert.id, button: 0 });
		await eventually(async () => (await openRequests()) === 0);
		await eventually(async () => (await mac.removed()).includes(alert.id));
		assert.deepEqual(await mac.calls("open"), []);
	});

	it("opens in the Pi app on a click", async () => {
		const session = await sessionWith([]);
		await ask(session, "Run lint too?", ["Yes", "No"]);
		const { id } = await alertNumber(1);
		await mac.says({ kind: "opened", id });
		await eventually(async () => (await mac.calls("open")).length === 1);
		assert.deepEqual(await mac.calls("open"), ["-b com.earendil.pi-roam"]);

		const opened = await as(async (ctx) =>
			until((await ctx.get(Away, {})).opened, (value) => value !== null, within("the opened alert", ctx)),
		);

		assert.equal(opened?.place.session, session);
		assert.equal(`request:${String(opened.place.request)}`, id);
		assert.equal(await openRequests(), 1);
	});

	it("shows no text or answers when I turned the text off", async () => {
		await set(AlertText, false);
		await ask(await sessionWith([]), "Run lint too?", ["Yes", "No"]);
		const { body, buttons } = await alertNumber(1);
		assert.equal(body, "Waiting for your answer.");
		assert.deepEqual(buttons, []);
	});

	it("stays quiet when I look at it, muted it, paused alerts or turned them off", async () => {
		const looked = await sessionWith([]);
		const muted = await sessionWith([]);
		await as(async (ctx) => (await ctx.get(MyMarks, {})).set(markOn(muted, Muted.name, true), ctx));

		await lookingAt(looked, async () => {
			await ask(looked, "Seen?", ["Yes", "No"]);
			await ask(muted, "Muted?", ["Yes", "No"]);
			await sleep(QUIET_MS);
		});

		await lookingAt(INBOX, async () => {
			await ask(looked, "In the Inbox?", ["Yes", "No"]);
			await sleep(QUIET_MS);
		});

		await set(PausedUntil, Date.now() + 60_000);
		await ask(looked, "Paused?", ["Yes", "No"]);
		await sleep(QUIET_MS);
		await set(PausedUntil, 0);
		await set(AskAlerts, false);
		await ask(looked, "Off?", ["Yes", "No"]);
		await sleep(QUIET_MS);
		assert.deepEqual(await mac.shown(), []);
	});
});

describe("a finished run", () => {
	beforeEach(async () => {
		await set(RunAlerts, "all");
	});

	it("alerts with its answer's first line, until I look at it", async () => {
		const session = await sessionWith([STEP, "## Done.\n\nThe installer links my-pi first."]);
		await say(session);
		const alert = await alertNumber(1);

		assert.deepEqual(
			{ ...alert, id: "" },
			{ id: "", title: "Sign-in", subtitle: "Home", body: "Done.", sound: false, buttons: [] },
		);

		await lookingAt(session, async () => eventually(async () => (await mac.removed()).includes(alert.id)));
	});

	it("stays quiet when I saw it end and left", async () => {
		const session = await sessionWith([STEP, "Done."]);

		await lookingAt(session, async () => {
			await say(session);
			await awake("working", (working) => working === 1);
			await awake("working", (working) => working === 0);
			await sleep(500);
		});

		await sleep(QUIET_MS);
		assert.deepEqual(await mac.shown(), []);
	});

	it("alerts with the reason when it fails", async () => {
		await say(await sessionWith([BROKEN]));
		const { title, body } = await alertNumber(1);
		assert.equal(title, "Sign-in");
		assert.match(body, /^Stopped: ./);
	});

	it("joins several into one alert", async () => {
		const sessions = [await sessionWith([STEP, "One."]), await sessionWith([STEP, "Two."])];
		await Promise.all(sessions.map(say));
		const { title, subtitle, body } = await alertNumber(1);
		assert.deepEqual([title, subtitle, body], ["2 sessions finished", "Home", "Sign-in · Sign-in"]);
		await sleep(QUIET_MS);
		assert.equal((await mac.shown()).length, 1);
	});

	it("alerts once for a session that finishes twice in a row", async () => {
		const session = await sessionWith([STEP, "One.", "Two."]);
		await say(session);
		await awake("working", (working) => working === 1);
		await awake("working", (working) => working === 0);
		await say(session);
		await eventually(async () => (await mac.shown()).at(-1)?.body === "Two.");
		assert.ok((await mac.shown()).every(({ title }) => title === "Sign-in"));
	});

	it("stays quiet under a minute by default", async () => {
		await set(RunAlerts, "long");
		const session = await sessionWith([STEP, "Done."]);
		await say(session);
		await awake("working", (working) => working === 1);
		await awake("working", (working) => working === 0);
		await sleep(QUIET_MS);
		assert.deepEqual(await mac.shown(), []);
	});
});

describe("the Mac", () => {
	it("stays awake while an agent works", async () => {
		const session = await sessionWith([STEP, "Done."]);
		assert.deepEqual(await mac.calls("caffeinate"), []);
		await say(session);
		await awake("state", (state) => state === "awake");
		await eventually(async () => (await mac.calls("caffeinate")).length === 1);
		assert.deepEqual(await mac.calls("caffeinate"), [`start -i -w ${String(process.pid)}`]);
	});

	it("stays awake until I stop it, whatever the agents do", async () => {
		await set(AwakeWhile, "never");
		await set(AwakeUntil, FOREVER);
		await awake("state", (state) => state === "awake");
		await eventually(async () => (await mac.calls("caffeinate")).length === 1);
		await set(AwakeUntil, 0);
		await awake("state", (state) => state === "may-sleep");
		await eventually(async () => (await mac.calls("caffeinate")).at(-1) === "stop");
	});

	it("may sleep on a low battery", async () => {
		await mac.battery("Battery Power", 15);
		await set(AwakeUntil, FOREVER);
		await awake("state", (state) => state === "low-battery");
		assert.deepEqual(await mac.calls("caffeinate"), []);
	});
});

it("alerts only for the sessions in focus, until the focus is over", async () => {
	await alertsBecome((state) => state !== "starting");
	await t.close(context);
	await start([ADHD]);
	const focused = await sessionWith([]);
	const parked = await sessionWith([]);
	const focus = { todo: "sign-in", sessions: [focused], since: Date.now() };
	await set(Focusing, { ...focus, until: null });
	await ask(parked, "Parked?", ["Yes", "No"]);
	await ask(focused, "Focused?", ["Yes", "No"]);
	assert.equal((await alertNumber(1)).body, "Focused?");
	await sleep(QUIET_MS);
	assert.equal((await mac.shown()).length, 1);

	const now = Date.now();
	const round = { focusedAt: focus.since, work: 25, rest: 5, round: 1, since: now, until: now + 60_000 };
	await set(Pacing, { ...round, isBreak: true });
	await ask(focused, "In the break?", ["Yes", "No"]);
	await sleep(QUIET_MS);
	assert.equal((await mac.shown()).length, 1);
	await set(Pacing, { ...round, isBreak: false });

	await set(Focusing, { ...focus, until: Date.now() });
	await ask(parked, "And now?", ["Yes", "No"]);
	assert.equal((await alertNumber(2)).body, "And now?");
});

it("says when alerts are blocked, and when they can't be built", async () => {
	await alertsBecome((state) => state === "ready");
	await mac.says({ kind: "denied" });
	await alertsBecome((state) => state === "denied");
	await t.close(context);
	await mac.withoutCompiler();
	await start();
	await alertsBecome((state) => state === "unavailable");
});

async function start(more: readonly string[] = []): Promise<void> {
	t = await testServer({ plugins: [ROOT, ...more, TEST_MODEL_PROVIDER], bases: "installed" }, context);
	owner = await machineOwner(t, context);

	home = await t.host.root(async (ctx) => {
		const things = await ctx.get(Things, {});

		const made = await makeWorkspace(
			things,
			Project,
			{ workspace: await things.pi({}, ctx), name: "Home", input: { folder }, by: byOwner() },
			ctx,
		);

		return made.workspace;
	}, context);
}

function byOwner() {
	return { kind: "person", person: owner.person } as const;
}

async function sessionWith(script: readonly string[]): Promise<SessionId> {
	const name = `model-${String(Math.random()).slice(2)}`;
	const provider = await testModelProvider(t, { workspace: home, by: owner, script, name }, context);

	return t.host.root(async (ctx) => {
		const things = await ctx.get(Things, {});
		const input = { model: { provider, model: ids.model("faux-1"), thinking: "off" } } as const;

		const made = await makeWorkspace(
			things,
			SessionWorkspace,
			{ workspace: home, name: "Sign-in", input, by: byOwner() },
			ctx,
		);

		return sessionOf(made.workspace);
	}, context);
}

async function say(session: SessionId): Promise<void> {
	await t.host.root(async (ctx) => {
		await (await ctx.get(SessionControl, { session })).send(
			{ text: "Go.", author: { ...byOwner(), name: "Pedro" }, requestId: uuidv7() },
			ctx,
		);
	}, context);
}

async function ask(session: SessionId, question: string, choices: readonly string[]): Promise<void> {
	await t.host.root(async (ctx) => {
		await raiseAsServer(
			await ctx.get(Things, {}),
			Question,
			{ workspace: session, input: { question, choices: [...choices] }, why: "", by: byOwner(), key: question },
			ctx,
		);
	}, context);
}

async function openRequests(): Promise<number> {
	return as(async (ctx) => (await ctx.get(RequestInbox, {})).count({}, ctx));
}

function markOn(session: SessionId, mark: string, value: JsonValue) {
	return { workspace: session, row: session, mark, value };
}

async function set<T extends JsonValue>(preference: Preference<T>, value: T): Promise<void> {
	await as(async (ctx) => {
		const mine = await ctx.get(MyPreferences, { key: preference.name });
		await mine.set({ version: preference.version, value }, ctx);
	});
}

async function lookingAt(at: string, during: () => Promise<void>): Promise<void> {
	await as(async (ctx) => {
		await ctx.get(Looking, { at });
		await during();
	});
}

async function awake<K extends "state" | "working">(
	key: K,
	is: (value: { state: string; working: number }[K]) => boolean,
): Promise<void> {
	await as(async (ctx) => {
		await until((await ctx.get(Away, {})).awake, (value) => is(value[key]), within(key, ctx));
	});
}

async function alertsBecome(is: (state: string) => boolean): Promise<void> {
	await as(async (ctx) => {
		await until((await ctx.get(Away, {})).alerts, is, within("the state of alerts", ctx));
	});
}

async function alertNumber(number: number) {
	await eventually(async () => (await mac.shown()).length >= number);
	const alert = (await mac.shown())[number - 1];
	assert.ok(alert);

	return alert;
}

async function eventually(done: () => Promise<boolean>): Promise<void> {
	const end = Date.now() + 20_000;

	while (!(await done())) {
		assert.ok(Date.now() < end, `still not so: ${done.toString()}`);
		await sleep(50);
	}
}

async function as<T>(fn: (ctx: Ctx<PiRoamPrincipal>) => Promise<T>): Promise<T> {
	return (await t.client(owner, context)).root(fn, context);
}
