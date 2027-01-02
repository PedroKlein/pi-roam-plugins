// The bench as an agent uses it: a real session whose scripted model tries a small plugin in test Pis of its own.
import assert from "node:assert/strict";
import { mkdirSync, readFileSync, symlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { after, before, describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { BACKGROUND_CONTEXT as context, epochNow } from "@earendil-works/pi-roam/v1";
import { type MachineId, ThisDevice } from "@earendil-works/pi-roam/v1/environments";
import { OneThing, ServerRuntime } from "@earendil-works/pi-roam/v1/server";
import {
	BROWSER_SKIP,
	builtInPlugin,
	ids,
	TEST_MODEL_PROVIDER,
	type TestHarness,
	type TestServer,
	testHarness,
	testServer,
} from "@earendil-works/pi-roam/v1/testing";
import { fauxAssistantMessage, fauxText, fauxToolCall } from "@earendil-works/pi-roam/v1/worker";
import type { Runs } from "../contract.ts";
import type { UpdateResult } from "../src/results.ts";
import { standingOf } from "../src/standing.ts";
import type { Words } from "../src/words.ts";
import { type Shop, shop } from "./shop.ts";

const ROOT = fileURLToPath(new URL("../", import.meta.url));

interface Answer<W extends keyof Runs> {
	readonly result?: NonNullable<Runs[W]>["result"];
	readonly failed?: string;
}

describe("the agents' tools", { skip: BROWSER_SKIP }, () => {
	let repo: Shop;
	let t: TestServer;
	let h: TestHarness;

	before(async () => {
		repo = shop({ scene: true });
		t = await testServer({ plugins: [ROOT, TEST_MODEL_PROVIDER], bases: "installed" }, context);

		const machine = await t.host.root(
			async (ctx) => (await ctx.get(OneThing, { kind: ThisDevice.name })).thing.value as MachineId,
			context,
		);

		const plugins = [ROOT, builtInPlugin("environments")];

		h = await testHarness(
			t,
			{ plugins, settings: "agent thing", location: { machine, folder: ids.folder(repo.deploys) } },
			context,
		);
	});

	after(async () => {
		await h.close(context);
		await t.close(context);
		repo.remove();
	});

	const script = async (code: string): Promise<string> => {
		h.respond([
			fauxAssistantMessage([fauxToolCall("codemode", { code })], { stopReason: "toolUse" }),
			fauxAssistantMessage([fauxText("Done.")]),
		]);

		await h.ask("Go on", context);

		return (h.results().at(-1)?.text ?? "").replace(/^[\s\S]*?\nOutput:\n/, "");
	};

	const run = async <W extends keyof Runs>(what: W, args: object = {}): Promise<Answer<W>> => {
		const said = await script(
			`return JSON.stringify(await tools.pedroklein__workbench__bench__${what}(${JSON.stringify(args)}))`,
		);

		assert.match(said, /^\{/, said);

		return JSON.parse(said) as Answer<W>;
	};

	it("says what a Viewer may not press, and shows each picture", async () => {
		const { result, failed } = await run("try");
		assert.equal(failed, undefined);

		assert.deepEqual(
			result?.shots.map(({ look }) => look),
			["light", "dark", "phone", "viewer"],
		);

		assert.equal(result.shots[0]?.title, "Shop board");

		assert.deepEqual(result.problems, [
			{ kind: "refused", label: "Approve", text: "Not allowed", at: "src/board.tsx:9" },
		]);

		const size = await script(
			`return (await tools.pedroklein__workbench__bench__picture(${JSON.stringify({ id: result.shots[0].id })})).image.data.length`,
		);

		assert.ok(Number(size) > 1000, size);
	});

	it("keeps calls that come at once in one Workbench, one after the other", async () => {
		const said = await script(
			`const { pedroklein__workbench__bench__agents: agents, pedroklein__workbench__bench__try: look, pedroklein__workbench__bench__update: update } = tools;
			const answers = await Promise.all([...Array.from({ length: 8 }, () => agents({ asks: [] })), look({}), update({})]);
			return JSON.stringify(answers.map(({ told, failed }) => [told.bench, failed ?? ""]))`,
		);

		const answers = JSON.parse(said) as [string, string][];
		assert.equal(new Set(answers.map(([bench]) => bench)).size, 1);

		assert.deepEqual(
			answers.slice(-2).map(([, failed]) => failed),
			["", ""],
		);
	});

	it("says which plain requests the session's models understood", async () => {
		// The scripted model says only "ok".
		const asks = [
			{ ask: "Are you there?", uses: [], says: "OK" },
			{ ask: "What is live right now?", uses: ["read"] },
		];

		const { result: own, failed } = await run("agents", { asks });
		assert.equal(failed, undefined);

		assert.deepEqual(
			own?.answers.map(([answer]) => answer?.right),
			[true, false],
		);

		assert.match(own.reads, /Read the board before you say what is live/);

		const { result: others, failed: missed } = await run("agents", { asks, models: ["faux-1", "faux thinking"] });
		assert.equal(missed, undefined);

		assert.deepEqual(
			others?.models.map((model) => model.split("/")[1]),
			["faux-1", "faux-thinking"],
		);

		assert.deepEqual(
			others.answers.map((answers) => answers.map(({ right }) => right)),
			[
				[true, true],
				[false, false],
			],
		);
	});

	it("finds saved data that the new version can't open, and what else is missing before it goes out", async () => {
		const { result: update, failed } = await run("update");
		assert.equal(failed, undefined);
		assert.deepEqual([update?.from.version, update?.from.source, update?.to.version], ["0.4.0", "git", "0.5.0"]);
		assert.deepEqual(update?.sameVersion, [{ name: "deploys", version: 1 }]);
		assert.ok(update.errors.length !== 0);
		assert.ok(update.diff.some((line) => line.startsWith("+") && line.includes("waitsFor")));

		const { result: ship } = await run("ship");
		const states = Object.fromEntries((ship?.checks ?? []).map(({ name, state }) => [name, state]));
		assert.equal(states["update"], "missing");
		assert.equal(states["version"], "done");
		assert.equal(ship?.beforeFailed, undefined);
		assert.ok(ship?.before !== undefined && ship.after !== undefined);
	});

	it("says that a plugin's page fails with another Pi Roam, and not that its data is lost", async () => {
		const { value: runtime } = await t.host.registry(ServerRuntime, context);
		const cache = join(runtime.cacheDir, "workbench");
		mkdirSync(cache, { recursive: true });
		symlinkSync(repo.root, join(cache, "roam-9.9.9"));
		const board = join(repo.deploys, "src", "board.tsx");
		writeFileSync(board, readFileSync(board, "utf8").replace("held.data.deploys", "held.data.gone"));

		const { result, failed } = await run("roam", { version: "9.9.9" });
		assert.equal(failed, undefined);

		assert.deepEqual(
			result?.plugins.map(({ title, state, step }) => [title, state, step]),
			[["Deploys", "needs", "page"]],
		);
	});
});

it("warns of an update that changes what was saved, and refuses one that loses it", () => {
	const words = ((key: string) => key) as unknown as Words;

	const toneOf = (found: Partial<UpdateResult>): string | undefined => {
		const result: UpdateResult = {
			from: { version: "0.4.0", source: "git", name: "abc" },
			to: { version: "0.5.0" },
			kept: [{ name: "board", saved: 2, opened: 2, same: 2 }],
			errors: [],
			sameVersion: [],
			diff: [],
			freshErrors: [],
			ms: 1,
			...found,
		};

		return standingOf("update", { update: { at: epochNow(), result } }, "Deploys", words)?.tone;
	};

	assert.equal(toneOf({}), "good");
	assert.equal(toneOf({ kept: [{ name: "board", saved: 2, opened: 2, same: 1 }] }), "warn");
	assert.equal(toneOf({ kept: [{ name: "board", saved: 2, opened: 1, same: 1 }] }), "bad");
	assert.equal(toneOf({ sameVersion: [{ name: "rows", version: 1 }] }), "bad");
});
