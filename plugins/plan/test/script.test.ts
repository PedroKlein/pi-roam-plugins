// A script that runs a plan with subagents, on a real session's worker with a scripted model: how many work at once,
// what the plan says of them, and what a failed one holds up.
import assert from "node:assert/strict";
import { afterEach, beforeEach, it } from "node:test";
import { findPackageJSON } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { BACKGROUND_CONTEXT as context, idOf, ThingsList, until, withTicks } from "@earendil-works/pi-roam/v1";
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
import { PlanKind, type Script, type Step } from "../contract.ts";
import { partsOf } from "../src/steps.ts";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const ROAM = findPackageJSON("@earendil-works/pi-roam/v1", import.meta.url) ?? "";
const SUBAGENTS = join(dirname(ROAM), "plugins/subagents");
const PLAN = "tools.pedroklein__plan__plan__";

const MAKE = `const made = await ${PLAN}make({ title: "Move the plugins", steps: [
	{ id: "update", title: "Update each plugin", detail: "One commit each." },
	{ id: "open", title: "Open the pull requests", after: ["update"] },
] });`;

type Reply = ReturnType<typeof fauxAssistantMessage>;

let t: TestServer;
let h: TestHarness;
let owner: PagePerson;

beforeEach(async () => {
	t = await testServer({ plugins: [ROOT, TEST_MODEL_PROVIDER], bases: "installed" }, context);
	h = await testHarness(t, { plugins: [ROOT, SUBAGENTS], settings: "agent thing" }, context);
	owner = await machineOwner(t, context);
});

afterEach(async () => {
	try {
		await h.close(context);
	} finally {
		await t.close(context);
	}
});

it("gives the parts of a step to subagents, four at a time, and ends the step with the last", async () => {
	const atWork = new Set<string>();
	let most = 0;
	const seen: string[] = [];

	const result = await script(
		`${MAKE}
		const all = await Promise.all(["a","b","c","d","e","f"].map((part) => ${PLAN}run({ step: "update", part, task: "TASK " + part, tools: ["read"] })));
		const last = await ${PLAN}run({ step: "open", task: "TASK open" });
		return JSON.stringify([all.map(({ text }) => text), last.text]);`,
		async (name, turn, brief) => {
			if (turn === 0) {
				atWork.add(name);
				most = Math.max(most, atWork.size);
				seen.push(brief);

				return calls(
					`await ${PLAN}step({ step: "${name === "open" ? name : "update"}", part: "${name === "open" ? "" : name}", status: "${name === "b" ? "done" : "doing"}", note: "At ${name}" });`,
				);
			}

			if (name === "a") {
				const [update] = await steps();
				const parts = update === undefined ? [] : partsOf(update);
				assert.equal(parts.length, 6);
				assert.equal(parts.find((part) => part.name === "a")?.note, "At a");
			}

			await new Promise((resolve) => setTimeout(resolve, 50));
			atWork.delete(name);

			return says(`**Moved ${name}**\nMore of it.`);
		},
	);

	assert.match(result, /Moved a.*Moved f.*Moved open/s);
	assert.equal(most, 4);

	assert.match(
		seen.find((brief) => brief.includes("TASK a")) ?? "",
		/the part "a" of the step "Update each plugin".*One commit each\./s,
	);

	const [update, open] = await steps();
	assert.deepEqual([update?.status, open?.status, open?.note], ["done", "done", "Moved open"]);

	assert.deepEqual(
		(update === undefined ? [] : partsOf(update)).map(({ status, note }) => [status, note]),
		["a", "b", "c", "d", "e", "f"].map((name) => ["done", `Moved ${name}`]),
	);

	assert.match((await planNow()).script?.source ?? "", /Promise\.all/);
});

it("holds up the later steps while a part has failed, and takes that part again", async () => {
	const parts = (names: string) =>
		`const all = await Promise.all(${names}.map((part) => ${PLAN}run({ step: "update", part, task: "TASK " + part })));`;

	let broken = true;

	const subagent = (name: string, turn: number) =>
		name === "guard" && broken && turn === 0
			? calls(`await ${PLAN}step({ step: "update", part: "guard", status: "stuck", note: "2 tests fail" });`)
			: says(`Moved ${name}`);

	const first = await script(
		`${MAKE} ${parts('["ask", "guard"]')}
		try { await ${PLAN}run({ step: "open", task: "TASK open" }); } catch (error) { return all[1].error + "|" + error.message; }`,
		subagent,
	);

	assert.match(first, /2 tests fail\|.*"open" waits for "update" \(these parts failed: guard\)/);

	assert.deepEqual(
		(await steps()).map(({ status }) => status),
		["stuck", "todo"],
	);

	assert.match(
		h.sections().get("pedroklein-plan") ?? "",
		/Parts done, not to be run again: ask\n {2}Part failed: guard \(2 tests fail\)/,
	);

	broken = false;
	await script(`${parts('["guard"]')} await ${PLAN}run({ step: "open", task: "TASK open" });`, subagent);
	const [update, open] = await steps();
	assert.deepEqual([update?.status, open?.status], ["done", "done"]);

	assert.deepEqual(
		(update === undefined ? [] : partsOf(update)).map(({ name, agent }) => [name, agent]),
		[
			["ask", "update-ask"],
			["guard", "update-guard-2"],
		],
	);
});

it("keeps two subagents off one part, and a subagent from ending the step", async () => {
	const refusals: string[] = [];

	const result = await script(
		`${MAKE}
		const twice = await Promise.allSettled([1, 2].map(() => ${PLAN}run({ step: "update", part: "ask", task: "TASK ask" })));
		return twice.map(({ value, reason }) => value?.text ?? reason.message).join("|");`,
		(name, turn) =>
			turn === 0
				? calls(
						`try { await ${PLAN}step({ step: "update", status: "done" }); } catch (error) { return error.message; }`,
					)
				: says(name),
		(text) => refusals.push(text),
	);

	assert.match(result, /ask\|.*already has a subagent on part "ask"/);
	assert.match(refusals.join(), /A script runs/);
});

/** The agent runs `code`; its subagents answer as `subagent` says, by the name after TASK and the turn. */
async function script(
	code: string,
	subagent: (name: string, turn: number, brief: string) => Reply | Promise<Reply>,
	heard?: (result: string) => unknown,
): Promise<string> {
	const turns = new Map<string, number>();

	h.respond(
		Array.from(
			{ length: 100 },
			() => async (request: { messages: readonly { role: string; content: unknown }[] }) => {
				const texts = request.messages
					.filter(({ role }) => role === "user")
					.map(({ content }) =>
						typeof content === "string"
							? content
							: (content as { text?: string }[]).map(({ text }) => text ?? "").join("\n"),
					);

				const brief = texts.findLast((text) => text.includes("TASK ")) ?? "";
				const name = /TASK (\w+)/.exec(brief)?.[1];
				const turn = turns.get(name ?? "") ?? 0;
				turns.set(name ?? "", turn + 1);
				const last = request.messages.at(-1);

				if (name === undefined) {
					return turn > 0 ? says("Done.") : calls(code);
				}

				if (last?.role === "toolResult") {
					heard?.(JSON.stringify(last.content));
				}

				return subagent(name, turn, brief);
			},
		),
	);

	assert.equal((await h.ask("Go on.", context)).status, "done");

	return h.results().at(-1)?.text ?? "";
}

function says(text: string): Reply {
	return fauxAssistantMessage([fauxText(text)]);
}

function calls(code: string): Reply {
	return fauxAssistantMessage([fauxToolCall("codemode", { code })], { stopReason: "toolUse" });
}

async function steps(): Promise<readonly Step[]> {
	return (await planNow()).steps;
}

async function planNow(): Promise<{ steps: Step[]; script: Script | null }> {
	return (await t.client(owner, context)).root(async (ctx) => {
		const { list } = await ctx.get(ThingsList, { workspace: h.workspace, kind: PlanKind.name, from: "" });
		const row = (await until(list, (now) => now.rows.length > 0, within("the plan's row", ctx))).rows.at(-1);
		const thing = row === undefined ? undefined : idOf(PlanKind, row);
		assert.ok(thing);
		const read = withTicks(await ctx.get(PlanKind.contract, { workspace: h.workspace, thing }), "read");
		assert.ok(read);

		return {
			steps: [...(await until(read.steps, () => true, ctx))],
			script: await until(read.script, () => true, ctx),
		};
	}, context);
}
