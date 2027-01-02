// A plan as an agent and a person work on it, on a real server and a real session's worker with a scripted model: what
// the tools take and refuse, what the prompt says, and when a person's step stands in the Inbox.
import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";
import { BACKGROUND_CONTEXT as context, withTicks } from "@earendil-works/pi-roam/v1";
import {
	owner as machineOwner,
	TEST_MODEL_PROVIDER,
	type TestHarness,
	testHarness,
	testServer,
} from "@earendil-works/pi-roam/v1/testing";
import { fauxAssistantMessage, fauxText, fauxToolCall } from "@earendil-works/pi-roam/v1/worker";
import type { Step } from "../contract.ts";
import { asked, inbox, onPlan, PLAN, planNow, ROOT, type Site } from "./world.ts";

const STEPS = [
	{ id: "chips", title: "Port the chip tests", doneWhen: "All 5 pass" },
	{ id: "editor", title: "Port the editor tests", after: ["chips"] },
	{ id: "version", title: "Check the Roam version", detail: "Open Settings, then About.", yours: true },
	{ id: "open", title: "Open the pull request", after: ["editor", "version"] },
];

let w: Site;
let h: TestHarness;

beforeEach(async () => {
	const server = await testServer({ plugins: [ROOT, TEST_MODEL_PROVIDER], bases: "installed" }, context);
	h = await testHarness(server, { plugins: [ROOT] }, context);
	w = { server, owner: await machineOwner(server, context) };
});

afterEach(async () => {
	try {
		await h.close(context);
	} finally {
		await w.server.close(context);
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

		await onPlan(w, h.workspace, async (plan, ctx) =>
			withTicks(plan, "edit")?.comment({ step: "editor", text: "Keep the old helper" }, ctx),
		);

		assert.equal(
			(await promptAfter())?.replace(/\([0-9a-f-]{36}\)/, "(id)"),
			[
				"<pedroklein-plan>",
				'Your plan "Port the page tests" (id), 1 of 4 done. Open steps:',
				"- editor [free]: Port the editor tests",
				`  ${w.owner.name} wrote: Keep the old helper`,
				"- version [for a person here, everyone here was asked]: Check the Roam version",
				"  Open Settings, then About.",
				"- open [waits for editor, version]: Open the pull request",
				"Keep it true with pedroklein__plan__plan__step as you go.",
				"</pedroklein-plan>",
			].join("\n"),
		);
	});
});

it("asks a person for their step once the steps before it are done, until the agent closes it", async () => {
	const [chips, , version] = STEPS;
	await run(call("make", { title: "Later", steps: [chips, { ...version, after: ["chips"] }] }));
	await inboxIsEmpty();
	await run(step("chips", "done"));
	await asked(w);
	await run(step("version", "skipped", "Not needed"));
	await inboxIsEmpty();
});

function call(tool: string, args: object): string {
	return `return await ${PLAN}${tool}(${JSON.stringify(args)});`;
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

async function steps(): Promise<readonly Step[]> {
	return (await planNow(w, h.workspace)).steps;
}

async function inboxIsEmpty(): Promise<void> {
	await inbox(w, (requests) => (requests.length === 0 ? true : undefined));
}
