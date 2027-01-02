// A deck as the agent and people work on it, on a real server and a real session's worker with a scripted model.
import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import {
	type Ctx,
	BACKGROUND_CONTEXT as context,
	idOf,
	type PiRoamPrincipal,
	participant,
	ThingsList,
	until,
	viewer,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import {
	builtInPlugin,
	owner as machineOwner,
	type PagePerson,
	person,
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
import { type DeckId, DeckKind, Presenter } from "../contract.ts";

const ARTIFACTS = fileURLToPath(new URL("../../artifacts/", import.meta.url));
const ROOT = fileURLToPath(new URL("../", import.meta.url));
const MENTIONS = builtInPlugin("mentions");

let t: TestServer;
let h: TestHarness;
let owner: PagePerson;

beforeEach(async () => {
	t = await testServer({ plugins: [ARTIFACTS, ROOT, TEST_MODEL_PROVIDER], bases: "installed" }, context);
	h = await testHarness(t, { plugins: [ARTIFACTS, ROOT, MENTIONS] }, context);
	owner = await machineOwner(t, context);
});

afterEach(async () => {
	try {
		await h.close(context);
	} finally {
		await t.close(context);
	}
});

describe("a deck", () => {
	it("makes no slide before the agent read how", async () => {
		await run(call("make", { title: "Late bus" }));
		assert.match(await refused(slide("cover")), /First read how to make slides/u);
		assert.match(await run(call("look", {})), /One slide, one thought/u);
		await run(slide("cover"));
		assert.deepEqual((await now(owner)).slides, ["cover"]);
	});

	it("keeps its slides in the order asked for", async () => {
		await make("cover", "chart", "ask");
		await run(slide("steps", { before: "ask" }));
		await run(call("slide", { slide: "ask", before: "chart" }));
		assert.deepEqual((await now(owner)).slides, ["cover", "ask", "chart", "steps"]);
		assert.match(await refused(slide("map", { before: "nowhere" })), /no other slide "nowhere"/u);
		await run(call("remove", { slide: "ask" }));
		assert.deepEqual((await now(owner)).slides, ["cover", "chart", "steps"]);
	});

	it("changes a slide with edits, its notes without a new version, and keeps the versions before", async () => {
		await make("cover");
		await run(call("slide", { slide: "cover", edits: [{ old: "cover", new: "Late bus" }] }));
		await run(call("slide", { slide: "cover", notes: "Keep it short." }));
		assert.match(await run(call("source", { slide: "cover" })), /Late bus/u);
		assert.match(await run(call("source", { slide: "cover", version: 1 })), /<h1>cover/u);
		const outline = await run(call("read", {}));
		assert.match(outline, /version 2/u);
		assert.match(outline, /notes: Keep it short\./u);
	});

	it("tells the agent what a page found wrong with the card, and keeps its prompt the same", async () => {
		await make("cover");
		const before = h.sections().get("pedroklein-presentations");
		assert.match(before ?? "", /Presentation "Late bus"/u);

		await as(owner, async (deck, ctx) => {
			const page = withTicks(await ctx.get(DeckKind.contract, { workspace: h.workspace, thing: deck }), "join");
			await page?.faults({ slide: "cover", version: 1, faults: ["cut off on the right"] }, ctx);
		});

		const shown = await run(`${call("show", {}).replace("return", "const { wrong } =")} return wrong.join();`);
		assert.match(shown, /cover.*cut off/u);
		assert.equal(h.sections().get("pedroklein-presentations"), before);
	});

	it("stops saying that a slide is being changed when the agent never does", async (test) => {
		await make("cover");
		const waits = test.mock.method(globalThis, "setTimeout");
		await run(call("start", { slides: ["cover"] }));
		const [end] = waits.mock.calls.find(({ arguments: [, ms] }) => ms === 5 * 60_000)?.arguments ?? [];
		assert.deepEqual((await now(owner)).busy, ["cover"]);
		end?.();
		assert.deepEqual((await now(owner)).busy, []);
	});

	it("tells the agent what it was sent about a slide", async () => {
		await make("cover");

		await as(owner, async (deck, ctx) => {
			const talk = withTicks(await ctx.get(Talk, { workspace: h.workspace, artifact: deck }), "join");
			const part = { name: "", path: "", text: "" };
			await talk?.comment({ id: "c1", on: "cover", part, spot: { x: 0, y: 0 }, text: "Shorter." }, ctx);
		});

		assert.match(await run(call("read", {})), /Comment c1 on the whole of cover \(not sent to you yet\)/u);
	});
});

describe("a deck above the session, as on its workstream", () => {
	it("is read and changed by the session's agent, or only read", async () => {
		const deck = await makeAbove(t, h, DeckKind);
		await run(call("look", {}));
		await run(slide("cover", { deck }));
		assert.match(await run(call("read", { deck })), /cover/u);
		await onlyLook(t, h);
		assert.match(await run(call("read", { deck })), /cover/u);
		assert.match(await run(call("source", { slide: "cover", deck })), /<h1>cover/u);
		assert.match(await refused(slide("chart", { deck })), /but not edit it/u);
	});
});

describe("presenting", () => {
	it("shows everyone the presenter's slide, until they stop", async () => {
		await make("cover", "chart");
		const ana = await person(t, { name: "Ana", in: [h.workspace], role: participant }, context);

		await as(ana, async (deck, ctx) => {
			const ref = await ctx.get(DeckKind.contract, { workspace: h.workspace, thing: deck });
			const can = withTicks(ref, "join");
			assert.ok(can);
			await assert.rejects(can.go({ slide: "chart" }, ctx), /Only who presents/u);
			await ctx.get(Presenter, { workspace: h.workspace, deck });
			await can.go({ slide: "chart" }, ctx);
			const seen = await until(can.presenting, (on) => on !== null, within("someone presenting", ctx));
			assert.deepEqual([seen?.by.name, seen?.slide], ["Ana", "chart"]);
			await can.go({ slide: null }, ctx);
			await until(can.presenting, (on) => on === null, within("nobody presenting", ctx));
		});
	});

	it("isn't for those who may only look", async () => {
		await make("cover");
		const vic = await person(t, { name: "Vic", in: [h.workspace], role: viewer }, context);

		await assert.rejects(
			as(vic, async (deck, ctx) => ctx.get(Presenter, { workspace: h.workspace, deck })),
			/only watch/u,
		);
	});
});

type Asked = Record<string, unknown>;

function call(tool: string, args: Asked): string {
	return `return await tools.pedroklein__presentations__deck__${tool}(${JSON.stringify(args)});`;
}

function slide(id: string, more: Asked = {}): string {
	const html = `<section class="slide"><h1>${id}</h1></section>`;

	return `await tools.pedroklein__presentations__deck__slide(${JSON.stringify({ slide: id, title: id, html, ...more })});`;
}

async function make(...slides: readonly string[]): Promise<void> {
	await run(call("make", { title: "Late bus" }));
	await run(call("look", {}));
	await run(slides.map((id) => slide(id)).join("\n"));
}

function says(text: string) {
	return fauxAssistantMessage([fauxText(text)]);
}

/** The agent runs `code` in a turn of its own; what the script gave back. */
async function run(code: string): Promise<string> {
	const script = `return "<<" + await (async () => { ${code} })() + ">>";`;

	h.respond([
		fauxAssistantMessage([fauxToolCall("codemode", { code: script })], { stopReason: "toolUse" }),
		says("Done."),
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

async function as<T>(who: PagePerson, act: (deck: DeckId, ctx: Ctx<PiRoamPrincipal>) => Promise<T>): Promise<T> {
	return (await t.client(who, context)).root(async (ctx) => {
		const { list } = await ctx.get(ThingsList, { workspace: h.workspace, kind: DeckKind.name, from: "" });
		const row = (await until(list, ({ rows }) => rows.length > 0, within("the deck's row", ctx))).rows.at(-1);
		const deck = row === undefined ? undefined : idOf(DeckKind, row);
		assert.ok(deck);

		return act(deck, ctx);
	}, context);
}

async function now(who: PagePerson) {
	return as(who, async (deck, ctx) => {
		const ref = withTicks(await ctx.get(DeckKind.contract, { workspace: h.workspace, thing: deck }), "read");
		assert.ok(ref);

		return {
			slides: (await until(ref.slides, () => true, ctx)).map(({ id }) => id),
			busy: ref.busy.value.map((each) => each.slide),
		};
	});
}
