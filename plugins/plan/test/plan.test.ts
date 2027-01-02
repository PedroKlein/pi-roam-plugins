// A plan as an agent and a person work on it, on a real server and a real session's worker with a scripted model: what
// the tools take and refuse, what the prompt says, and when a person's step stands in the Inbox.
import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import {
	type Ctx,
	BACKGROUND_CONTEXT as context,
	idOf,
	type PiRoamPrincipal,
	type RequestId,
	RequestInbox,
	ThingsList,
	until,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import {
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
import { type PlanId, PlanKind, type Step } from "../contract.ts";

const ROOT = fileURLToPath(new URL("../", import.meta.url));

const STEPS = [
	{ id: "chips", title: "Port the chip tests", doneWhen: "All 5 pass" },
	{ id: "editor", title: "Port the editor tests", after: ["chips"] },
	{ id: "version", title: "Check the Roam version", detail: "Open Settings, then About.", yours: true },
	{ id: "open", title: "Open the pull request", after: ["editor", "version"] },
];

let t: TestServer;
let h: TestHarness;
let owner: PagePerson;

beforeEach(async () => {
	t = await testServer({ plugins: [ROOT, TEST_MODEL_PROVIDER], bases: "installed" }, context);
	h = await testHarness(t, { plugins: [ROOT] }, context);
	owner = await machineOwner(t, context);
});

afterEach(async () => {
	try {
		await h.close(context);
	} finally {
		await t.close(context);
	}
});

it("shows agents its tools whole, which Roam does up to 6,000 characters", async () => {
	const shown = await script(`return api("pedroklein__plan__plan");`);
	assert.match(shown, /not all at the end/);
	assert.match(shown, /while \(!a\.go\)/);
	assert.doesNotMatch(shown, /describeNamespace|…/);
});

describe("an agent's plan", () => {
	it("starts a step only once the steps before it are done", async () => {
		assert.deepEqual((await run(make())).free, ["chips"]);
		assert.match(await refused(step("editor", "doing")), /"editor" waits for chips/);
		await run(step("chips", "doing"));
		assert.deepEqual((await run(step("chips", "done", "5 of 5 pass"))).free, ["editor"]);
		await run(step("editor", "doing", "6 of 9 ported"));

		const [chips, editor] = await steps();
		assert.deepEqual([chips?.status, chips?.note], ["done", "5 of 5 pass"]);
		assert.deepEqual([editor?.status, editor?.note, editor?.by?.session], ["doing", "6 of 9 ported", h.workspace]);
	});

	it("refuses steps that can't be followed", async () => {
		const plan = (taken: object[]) => call("make", { title: "Plan", steps: taken });
		const a = { id: "a", title: "A" };
		assert.match(await refused(plan([a, a])), /same id/);
		assert.match(await refused(plan([{ ...a, after: ["b"] }])), /comes after "b", which isn't in the plan/);

		assert.match(
			await refused(
				plan([
					{ ...a, after: ["b"] },
					{ id: "b", title: "B", after: ["a"] },
				]),
			),
			/each other: a, b/,
		);

		assert.match(await refused(step("a", "done")), /no plan/);
		await run(make());
		assert.match(await refused(step("nope", "done")), /no step "nope"/);
		assert.match(await refused(step("chips", "stuck")), /Say in `note` why/);
		assert.match(await refused(call("run", { step: "version", task: "Look" })), /pedroklein__plan__plan__wait\b/);
	});

	it("takes steps in, changes and drops them, with why", async () => {
		await run(make());

		const { free } = await run(
			call("change", {
				why: "The helper breaks both",
				add: [{ id: "helper", title: "Fix the click helper" }],
				edit: [{ id: "editor", after: ["helper"] }],
				skip: ["chips"],
			}),
		);

		assert.deepEqual(free, ["helper"]);
		const all = await steps();
		assert.equal(all.find(({ id }) => id === "helper")?.changed, "The helper breaks both");
		assert.equal(all.find(({ id }) => id === "chips")?.note, "The helper breaks both");
		assert.match(await refused(call("change", { why: "No", edit: [{ id: "chips", title: "X" }] })), /is closed/);
	});

	it("is finished once every step is closed, and open again with a new one", async () => {
		await run(call("make", { title: "Short", steps: [{ id: "a", title: "A" }] }));
		await run(step("a", "done"));
		assert.equal(await promptAfter(), undefined);
		await run(call("change", { why: "More", add: [{ id: "b", title: "B" }] }));
		assert.match((await promptAfter()) ?? "", /1 of 2 done[\s\S]*- b \[free\]: B/);
	});

	it("shows its open steps in the prompt, with what a person wrote on them", async () => {
		await run(make());
		await run(step("chips", "done"));

		await asOwner(async (ctx) => {
			const ref = await planAs(ctx);
			await withTicks(ref, "edit")?.comment({ step: "editor", text: "Keep the old helper" }, ctx);
		});

		assert.equal(
			(await promptAfter())?.replace(/\([0-9a-f-]{36}\)/, "(id)"),
			[
				"<pedroklein-plan>",
				'Your plan "Port the page tests" (id), 1 of 4 done. Open steps:',
				"- editor [free]: Port the editor tests",
				`  ${owner.name} wrote: Keep the old helper`,
				"- version [for a person here, everyone here was asked]: Check the Roam version",
				"  Open Settings, then About.",
				"- open [waits for editor, version]: Open the pull request",
				"Keep it true with pedroklein__plan__plan__step as you go.",
				"</pedroklein-plan>",
			].join("\n"),
		);
	});
});

describe("a person's step", () => {
	it("is asked for only once the steps before it are done", async () => {
		const [chips, , version] = STEPS;
		await run(call("make", { title: "Later", steps: [chips, { ...version, after: ["chips"] }] }));
		await inboxHolds(0);
		await run(step("chips", "done"));
		await asked();
	});

	it("leaves the Inbox when the agent closes it", async () => {
		await run(make());
		await asked();
		await run(step("version", "skipped", "Not needed"));
		await inboxHolds(0);
	});
});

function call(tool: string, args: object): string {
	return `return await tools.pedroklein__plan__plan__${tool}(${JSON.stringify(args)});`;
}

function make(): string {
	return call("make", { title: "Port the page tests", steps: STEPS });
}

function step(id: string, status: string, note?: string): string {
	return call("step", { step: id, status, ...(note === undefined ? {} : { note }) });
}

function says(text: string) {
	return fauxAssistantMessage([fauxText(text)]);
}

/** The agent runs `code` in a turn of its own; what the script printed. */
async function script(code: string): Promise<string> {
	h.respond([fauxAssistantMessage([fauxToolCall("codemode", { code })], { stopReason: "toolUse" }), says("Done.")]);
	assert.equal((await h.ask("Go on.", context)).status, "done");

	return h.results().at(-1)?.text ?? "";
}

async function run(code: string): Promise<{ free: string[] }> {
	const result = await script(`return "<<" + JSON.stringify(await (async () => { ${code} })()) + ">>";`);
	const json = /<<(.*)>>/s.exec(result)?.[1];
	assert.ok(json !== undefined, result);

	return JSON.parse(json) as { free: string[] };
}

async function refused(code: string): Promise<string> {
	return script(`try { await (async () => { ${code} })(); } catch (error) { return error.message; } return "taken";`);
}

/** The plan's section of the next request's prompt. */
async function promptAfter(): Promise<string | undefined> {
	h.respond([says("ok")]);
	assert.equal((await h.ask("Hi.", context)).status, "done");

	return h.sections().get("pedroklein-plan");
}

async function asOwner<T>(fn: (ctx: Ctx<PiRoamPrincipal>) => Promise<T>): Promise<T> {
	return (await t.client(owner, context)).root(fn, context);
}

async function planAs(ctx: Ctx<PiRoamPrincipal>) {
	const { list } = await ctx.get(ThingsList, { workspace: h.workspace, kind: PlanKind.name, from: "" });
	const { rows } = await until(list, (now) => now.rows.length > 0, within("the plan's row", ctx));
	const row = rows.at(-1);
	const thing: PlanId | undefined = row === undefined ? undefined : idOf(PlanKind, row);
	assert.ok(thing);

	return ctx.get(PlanKind.contract, { workspace: h.workspace, thing });
}

async function steps(): Promise<readonly Step[]> {
	return asOwner(async (ctx) => {
		const read = withTicks(await planAs(ctx), "read");
		assert.ok(read);

		return [...(await until(read.steps, () => true, ctx))];
	});
}

async function inbox<T>(ok: (requests: RequestId[]) => T | undefined): Promise<T> {
	return asOwner(async (ctx) => {
		const box = await ctx.get(RequestInbox, {});
		const watching = await box.revision.watch(ctx);

		try {
			for (;;) {
				const revision = box.revision.value;
				const found = ok((await box.actionablePage({ limit: 10 }, ctx)).rows.map(({ request }) => request));

				if (found !== undefined) {
					return found;
				}

				await until(box.revision, (now) => now !== revision, within("the Inbox", ctx));
			}
		} finally {
			await watching.stop();
		}
	});
}

async function asked(): Promise<RequestId> {
	return inbox(([request]) => request);
}

async function inboxHolds(count: number): Promise<void> {
	await inbox((requests) => (requests.length === count ? true : undefined));
}
