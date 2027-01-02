// An explainer as the agent and people work on it, on a real server and a real session's worker with a scripted model.
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import {
	type Ctx,
	BACKGROUND_CONTEXT as context,
	idOf,
	type PiRoamPrincipal,
	sessionOf,
	ThingsList,
	until,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import { type MachineId, ThisDevice } from "@earendil-works/pi-roam/v1/environments";
import { OneThing } from "@earendil-works/pi-roam/v1/server";
import {
	BROWSER_SKIP,
	builtInPlugin,
	ids,
	owner as machineOwner,
	type PagePerson,
	TEST_MODEL_PROVIDER,
	type TestHarness,
	type TestServer,
	testHarness,
	testServer,
	within,
} from "@earendil-works/pi-roam/v1/testing";
import { fauxAssistantMessage, fauxText, fauxToolCall } from "@earendil-works/pi-roam/v1/worker";
import { makeAbove, onlyLook } from "../../../testing/above.ts";
import { Talk } from "../artifacts/contract.ts";
import { Checking, type ExplainerId, ExplainerKind, type Piece } from "../contract.ts";

const ARTIFACTS = fileURLToPath(new URL("../../artifacts/", import.meta.url));
const ROOT = fileURLToPath(new URL("../", import.meta.url));

let t: TestServer;
let h: TestHarness;
let owner: PagePerson;
let folder: string;

beforeEach(async () => {
	folder = mkdtempSync(join(tmpdir(), "explainer-"));
	writeFileSync(join(folder, "tasks.md"), "# Tasks\n\nSaved before each step.\nStarted again after a restart.\n");
	writeFileSync(join(folder, "trace.mjs"), "run(1)");
	writeFileSync(join(folder, "trace.json"), `[{"task":"</script>Read"}]`);
	t = await testServer({ plugins: [ARTIFACTS, ROOT, TEST_MODEL_PROVIDER], bases: "installed" }, context);

	const machine = await t.host.root(
		async (ctx) => (await ctx.get(OneThing, { kind: ThisDevice.name })).thing.value as MachineId,
		context,
	);

	const plugins = [ARTIFACTS, ROOT, builtInPlugin("mentions"), builtInPlugin("environments")];
	h = await testHarness(t, { plugins, location: { machine, folder: ids.folder(folder) } }, context);
	owner = await machineOwner(t, context);
	await run(call("make", { title: "Kept work" }));
});

afterEach(async () => {
	try {
		await h.close(context);
	} finally {
		await t.close(context);
		rmSync(folder, { recursive: true });
	}
});

describe("an explainer", () => {
	it("makes no part before the agent read how", async () => {
		assert.match(await refused(part("saves")), /First read how to explain/u);
		assert.match(await run(call("look", {})), /One part, one idea, one picture/u);
		await run(part("saves"));
		assert.deepEqual(await outline(), ["saves"]);
	});

	it("opens an answer under what somebody asked about, and settles the question", async () => {
		await learn();
		await run(part("saves") + part("plug"));
		await ask("c1", "saves", "Save 5");
		await run(part("save-5", { answers: "c1" }));
		await run(part("task-12", { under: "save-5" }));

		const pieces = await now();
		const answer = pieces.find(({ id }) => id === "save-5");
		assert.deepEqual([answer?.under?.piece, answer?.under?.at.name], ["saves", "Save 5"]);
		assert.equal(pieces.find(({ id }) => id === "task-12")?.under?.piece, "save-5");
		assert.match(await run(call("read", {})), /Comment c1 on Save 5 of saves \(resolved\)/u);

		assert.match(await refused(call("part", { part: "saves", under: "task-12" })), /can't stand under itself/u);
		await run(call("remove", { part: "saves" }));
		assert.deepEqual(await outline(), ["plug"]);
		assert.doesNotMatch(await run(call("read", {})), /c1/u);
	});

	it("keeps parts in the order asked for, and their versions", async () => {
		await learn();
		await run(part("saves") + part("plug") + part("roles", { before: "plug" }));
		assert.deepEqual(await outline(), ["saves", "roles", "plug"]);
		await run(call("part", { part: "plug", edits: [{ old: "plug", new: "Pull it" }] }));
		assert.match(await run(call("source", { part: "plug" })), /Pull it/u);
		assert.match(await run(call("source", { part: "plug", version: 1 })), /<p>plug/u);
	});
});

describe("an explainer above the session, as on its workstream", () => {
	it("is read and changed by the session's agent, or only read", async () => {
		const explainer = await makeAbove(t, h, ExplainerKind);
		await run(call("look", {}));
		await run(part("saves", { explainer }));
		assert.match(await run(call("read", { explainer })), /saves/u);
		await onlyLook(t, h);
		assert.match(await run(call("read", { explainer })), /saves/u);
		assert.match(await run(call("source", { part: "saves", explainer })), /<p>saves/u);
		assert.match(await refused(part("restarts", { explainer })), /but not edit it/u);
	});
});

describe("what the agent reads", () => {
	it("says all that the tools say, not cut short", async () => {
		const text = await run(`return await api("pedroklein__explainers__explainer");`);
		assert.match(text, /explainer__remove/u);
		assert.doesNotMatch(text, /…/u);
	});

	it("keeps its prompt the same while parts are made, comments come and go, and a page finds faults", async () => {
		await learn();
		await run(part("saves"));
		const before = h.sections().get("pedroklein-explainers");
		assert.match(before ?? "", /Explainer "Kept work"/u);

		await run(part("plug"));
		await ask("c1", "saves", "Save 5");
		await run(part("save-5", { answers: "c1" }));

		await as(async (explainer, ctx) => {
			const at = { workspace: h.workspace, thing: explainer };
			const page = withTicks(await ctx.get(ExplainerKind.contract, at), "join");
			await page?.faults({ piece: "plug", version: 1, faults: ["cut off on the right"] }, ctx);
		});

		assert.match(
			await run(`${call("show", {}).replace("return", "const { wrong } =")} return wrong.join();`),
			/plug.*cut off/u,
		);

		assert.equal(h.sections().get("pedroklein-explainers"), before);
	});
});

describe("where a part comes from", () => {
	it("keeps a recording as the program wrote it, for the parts that draw it", async () => {
		await learn();
		assert.match(await refused(part("saves", { recordings: ["trace"] })), /no recording "trace" here yet/u);
		assert.match(await run(record("trace.json")), /kept as JSON/u);
		await run(part("saves", { recordings: ["trace"] }));

		await as(async (explainer, ctx) => {
			const can = withTicks(
				await ctx.get(ExplainerKind.contract, { workspace: h.workspace, thing: explainer }),
				"read",
			);

			assert.ok(can);
			const { recordings } = await can.source({ piece: "saves" }, ctx);
			assert.deepEqual(recordings, [{ id: "trace", text: `[{"task":"</script>Read"}]` }]);
		});
	});

	it("says when lines it was read from change, but not when they only move", async () => {
		await learn();
		await run(part("saves", { sources: [{ file: "tasks.md", lines: "3-4" }] }));
		const [source] = (await now())[0]?.sources ?? [];
		assert.equal(source?.kind === "file" && source.text, "Saved before each step.\nStarted again after a restart.");

		writeFileSync(
			join(folder, "tasks.md"),
			"# All tasks\n\nNew.\n\nSaved before each step.\nStarted again after a restart.\n",
		);

		assert.equal(await run(call("check", {})), "Nothing changed.");
		assert.deepEqual(await changed(), []);

		writeFileSync(join(folder, "tasks.md"), "# Tasks\n\nSaved after each step.\n");
		assert.match(await run(call("check", {})), /saves\): tasks\.md, line 3, changed/u);
		assert.deepEqual(await changed(), [{ piece: "saves", file: "tasks.md", from: 3 }]);

		rmSync(join(folder, "tasks.md"));
		assert.deepEqual(await changed(), [{ piece: "saves", file: "tasks.md", from: 3, isGone: true }]);
	});

	it("says when a file that a recording ran is different now", async () => {
		await learn();
		await run(record("trace.json"));
		await run(part("saves", { recordings: ["trace"] }));
		assert.deepEqual(await changed(), []);

		writeFileSync(join(folder, "trace.mjs"), "run(2)");
		assert.match(await run(call("check", {})), /saves\): trace\.mjs, run for trace, changed/u);
		assert.deepEqual(await changed(), [{ piece: "saves", file: "trace.mjs", from: "trace" }]);

		await run(record("trace.json"));
		assert.deepEqual(await changed(), []);
	});

	it("makes a part although one of its sources is no good, and says which", async () => {
		await learn();

		const sources = [
			{ file: "tasks.md", lines: "3-4" },
			{ file: "tasks.md", lines: "1, 3-4" },
			{ file: "gone.md" },
			{ url: "example.com/tasks" },
		];

		const wrong = await run(drawn("saves", { sources }));
		assert.match(wrong, /tasks\.md has 5 lines, so not 1, 3-4/u);
		assert.match(wrong, /gone\.md can't be read/u);
		assert.match(wrong, /example\.com\/tasks/u);
		assert.equal((await now())[0]?.sources.length, 1);
	});

	it("has no fault in a part whose margins the page gives", { skip: BROWSER_SKIP }, async () => {
		await learn();
		assert.equal(await run(drawn("saves", { sources: [{ file: "tasks.md" }] })), "");
	});

	it("shows nobody a file that may hold secrets", async () => {
		await learn();
		mkdirSync(join(folder, ".keys"));
		writeFileSync(join(folder, ".keys", "token"), "secret");
		writeFileSync(join(folder, ".env"), "TOKEN=secret");
		assert.match(await refused(record(".env")), /may hold secrets/u);
		assert.match(await run(drawn("saves", { sources: [{ file: ".keys/token" }] })), /may hold secrets/u);
		assert.deepEqual((await now())[0]?.sources, []);
	});
});

type Asked = Record<string, unknown>;

function call(tool: string, args: Asked): string {
	return `return await tools.pedroklein__explainers__explainer__${tool}(${JSON.stringify(args)});`;
}

function part(id: string, more: Asked = {}): string {
	const args = { part: id, title: id, html: `<p>${id}</p>`, ...more };

	return `await tools.pedroklein__explainers__explainer__part(${JSON.stringify(args)});`;
}

/** Draws a part; the script gives back what is wrong with it. */
function drawn(id: string, more: Asked): string {
	return `${part(id, more).replace("await", "const { wrong } = await")} return wrong.join("; ");`;
}

function record(file: string): string {
	return call("record", { recording: "trace", file, how: "node trace.mjs", of: ["trace.mjs"] });
}

async function learn(): Promise<void> {
	await run(call("look", {}));
}

/** The agent runs `code` in a turn of its own; what the script gave back. */
async function run(code: string): Promise<string> {
	const script = `return "<<" + await (async () => { ${code} })() + ">>";`;

	h.respond([
		fauxAssistantMessage([fauxToolCall("codemode", { code: script })], { stopReason: "toolUse" }),
		fauxAssistantMessage([fauxText("Done.")]),
	]);

	assert.equal((await h.ask("Go on.", context)).status, "done");
	const text = h.results().at(-1)?.text ?? "";
	const given = /<<(.*)>>/su.exec(text)?.[1];
	assert.ok(given !== undefined, text);

	return given;
}

async function refused(code: string): Promise<string> {
	return run(`try { await (async () => { ${code} })(); } catch (error) { return error.message; } return "taken";`);
}

async function as<T>(act: (explainer: ExplainerId, ctx: Ctx<PiRoamPrincipal>) => Promise<T>): Promise<T> {
	return (await t.client(owner, context)).root(async (ctx) => {
		const { list } = await ctx.get(ThingsList, { workspace: h.workspace, kind: ExplainerKind.name, from: "" });
		const row = (await until(list, ({ rows }) => rows.length > 0, within("the explainer's row", ctx))).rows.at(-1);
		const explainer = row === undefined ? undefined : idOf(ExplainerKind, row);
		assert.ok(explainer);

		return act(explainer, ctx);
	}, context);
}

async function ask(id: string, on: string, name: string): Promise<void> {
	await as(async (explainer, ctx) => {
		const talk = withTicks(await ctx.get(Talk, { workspace: h.workspace, artifact: explainer }), "join");
		const element = { name, path: "p:nth-of-type(1)", text: on };
		await talk?.comment({ id, on, part: element, spot: { x: 0, y: 0 }, text: "Explain this" }, ctx);
	});
}

async function now(): Promise<readonly Piece[]> {
	return as(async (explainer, ctx) => {
		const ref = withTicks(
			await ctx.get(ExplainerKind.contract, { workspace: h.workspace, thing: explainer }),
			"read",
		);

		assert.ok(ref);

		return until(ref.pieces, () => true, ctx);
	});
}

async function outline(): Promise<string[]> {
	return (await now()).filter(({ under }) => under === null).map(({ id }) => id);
}

async function changed() {
	return as(async (explainer, ctx) => {
		const checking = withTicks(await ctx.get(Checking, { session: sessionOf(h.workspace) }), "read");
		assert.ok(checking);

		return checking.changed({ explainer }, ctx);
	});
}
