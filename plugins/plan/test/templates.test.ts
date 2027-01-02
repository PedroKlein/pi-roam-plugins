// Plans made from templates: what `follow` runs by itself and where it stops, and the templates people save.
import assert from "node:assert/strict";
import { findPackageJSON } from "node:module";
import { dirname, join } from "node:path";
import { afterEach, beforeEach, describe, it } from "node:test";
import {
	type Ctx,
	BACKGROUND_CONTEXT as context,
	type JsonValue,
	type PiRoamPrincipal,
	participant,
	until,
} from "@earendil-works/pi-roam/v1";
import {
	owner as machineOwner,
	type PagePerson,
	person,
	TEST_MODEL_PROVIDER,
	type TestHarness,
	testHarness,
	testServer,
} from "@earendil-works/pi-roam/v1/testing";
import { fauxAssistantMessage, fauxText, fauxToolCall } from "@earendil-works/pi-roam/v1/worker";
import { type Step, type Template, Templates } from "../contract.ts";
import { partsOf } from "../src/steps.ts";
import { as, PLAN, planNow, ROOT, type Site } from "./world.ts";

const ROAM = findPackageJSON("@earendil-works/pi-roam/v1", import.meta.url) ?? "";
const SUBAGENTS = join(dirname(ROAM), "plugins/subagents");

type Reply = ReturnType<typeof fauxAssistantMessage>;

let w: Site;
let h: TestHarness;

beforeEach(async () => {
	const server = await testServer({ plugins: [ROOT, TEST_MODEL_PROVIDER], bases: "installed" }, context);
	h = await testHarness(server, { plugins: [ROOT, SUBAGENTS], settings: "agent thing" }, context);
	w = { server, owner: await machineOwner(server, context) };
});

afterEach(async () => {
	try {
		await h.close(context);
	} finally {
		await w.server.close(context);
	}
});

describe("following a template", () => {
	it("runs the reviewers of a big change, then waits for the person", async () => {
		const briefs: string[] = [];

		const answer = await followed("review a big change", "Pull request 104", (brief) => {
			briefs.push(brief);

			return says(`Looked at ${partOf(brief)}`);
		});

		assert.deepEqual(
			answer.came.map(({ step, part }) => [step, part]),
			[
				["read", undefined],
				["look", "Does it work"],
				["look", "Is it safe"],
				["look", "Can it be less"],
				["happen", undefined],
			],
		);

		assert.ok(briefs.every((brief) => brief.includes("This is about: Pull request 104")));
		assert.match(briefs.at(-1) ?? "", /\[look, Is it safe\] Looked at Is it safe/);
		const now = await steps();

		assert.deepEqual(
			now.map(({ id, status }) => [id, status]),
			[
				["read", "done"],
				["look", "done"],
				["happen", "done"],
				["choose", "todo"],
				["fix", "todo"],
				["second", "todo"],
			],
		);

		assert.equal(now[3]?.yours, true);
		assert.notEqual(now[3].request, undefined);
	});

	it("gives each name a step found to an agent of its own", async () => {
		await followed("Same change in many files", "Rename the call", (brief) =>
			brief.includes('the step "Find the files"')
				? replies({ said: "Two files", parts: ["a.ts", "b.ts", "a.ts"] })
				: says(`Changed ${partOf(brief)}`),
		);

		const [, change] = await steps();
		assert.ok(change);

		assert.deepEqual(
			partsOf(change).map(({ name, status, note }) => [name, status, note]),
			[
				["a.ts", "done", "Changed a.ts"],
				["b.ts", "done", "Changed b.ts"],
			],
		);
	});

	it("stops where a subagent fails, and says how to try again", async () => {
		const { failed, next } = await followed("Review a big change", "Pull request 104", (brief, turn) =>
			partOf(brief) === "Is it safe" && turn === 0
				? calls(`await ${PLAN}step({ step: "look", part: "Is it safe", status: "stuck", note: "No access" });`)
				: says("Looked"),
		);

		assert.deepEqual(
			failed.map(({ step, part, error }) => [step, part, error]),
			[["look", "Is it safe", "No access"]],
		);

		assert.match(next, /To try again/);
		assert.equal((await steps())[2]?.status, "todo");
	});
});

describe("templates people save", () => {
	const MINE: Template = {
		title: "Add a plugin",
		about: "",
		steps: [
			{ id: "draw", title: "Draw it" },
			{ id: "pick", title: "Pick one", after: ["draw"], yours: true },
		],
	};

	it("are for every agent, whose own steps it leaves to them", async () => {
		await asPerson(w.owner, async (can, ctx) => can.keep(MINE, ctx));
		const listed = await ask(`return JSON.stringify(await ${PLAN}templates({}));`, () => says("No"));
		assert.match(listed, /Add a plugin/);

		const refused = await ask(
			`try { await ${PLAN}follow({ template: "Bake", name: "Bread", about: "Bread" }); } catch (error) { return error.message; }`,
			() => says("No"),
		);

		assert.match(refused, /no template "Bake".*Review a big change, .*, Add a plugin/);

		const { came } = await followed("Add a plugin", "Findings", () => says("No"));
		assert.deepEqual(came, []);

		assert.deepEqual(
			(await steps()).map(({ id, status }) => [id, status]),
			[
				["draw", "todo"],
				["pick", "todo"],
			],
		);
	});

	it("are replaced under the same title, removed only by who saved them, and refused when they can't be followed", async () => {
		const ben = await person(w.server, { name: "Ben", in: [h.workspace], role: participant }, context);
		await asPerson(w.owner, async (can, ctx) => can.keep(MINE, ctx));
		await asPerson(w.owner, async (can, ctx) => can.keep({ ...MINE, about: "Newer" }, ctx));
		const [kept, ...others] = await keptFor(w.owner);
		assert.ok(kept);
		assert.deepEqual([kept.template.about, kept.mine, others.length], ["Newer", true, 0]);
		assert.equal((await keptFor(ben))[0]?.mine, false);
		await asPerson(ben, async (can, ctx) => can.remove({ id: kept.id }, ctx));
		assert.equal((await keptFor(w.owner)).length, 1);
		await asPerson(w.owner, async (can, ctx) => can.remove({ id: kept.id }, ctx));
		assert.deepEqual(await keptFor(w.owner), []);

		const circle = [
			{ id: "a", title: "A", after: ["b"] },
			{ id: "b", title: "B", after: ["a"] },
		];

		await assert.rejects(
			asPerson(w.owner, async (can, ctx) => can.keep({ ...MINE, steps: circle }, ctx)),
			/wait for each other/,
		);
	});
});

interface Answer {
	readonly came: readonly { readonly step: string; readonly part?: string; readonly said: string }[];
	readonly failed: readonly { readonly step: string; readonly part?: string; readonly error: string }[];
	readonly next: string;
}

type Subagent = (brief: string, turn: number) => Reply;

async function followed(template: string, about: string, subagent: Subagent): Promise<Answer> {
	const args = JSON.stringify({ template, name: about, about });
	const said = await ask(`return "<<" + JSON.stringify(await ${PLAN}follow(${args})) + ">>";`, subagent);
	const json = /<<(.*)>>/s.exec(said)?.[1];
	assert.ok(json !== undefined, said);

	return JSON.parse(json) as Answer;
}

/** The agent runs `code`, its subagents answer as `subagent` says; what the code answered. */
async function ask(code: string, subagent: Subagent): Promise<string> {
	const turns = new Map<string, number>();

	h.respond(
		Array.from({ length: 60 }, () => (request: { messages: readonly { role: string; content: unknown }[] }) => {
			const said = request.messages.filter(({ role }) => role === "user").map(({ content }) => textOf(content));
			const brief = said.find((text) => text.includes("of a plan people watch."));
			const turn = turns.get(brief ?? "") ?? 0;
			turns.set(brief ?? "", turn + 1);

			if (brief !== undefined) {
				return subagent(brief, turn);
			}

			return turn === 0 ? calls(code) : says("Done.");
		}),
	);

	assert.equal((await h.ask("Go on.", context)).status, "done");

	return h.results().at(-1)?.text ?? "";
}

function textOf(content: unknown): string {
	return typeof content === "string"
		? content
		: (content as { text?: string }[]).map(({ text }) => text ?? "").join("\n");
}

function partOf(brief: string): string {
	return /This is the part "([^"]+)"/.exec(brief)?.[1] ?? "all";
}

function says(text: string): Reply {
	return fauxAssistantMessage([fauxText(text)]);
}

function calls(code: string): Reply {
	return fauxAssistantMessage([fauxToolCall("codemode", { code })], { stopReason: "toolUse" });
}

/** A subagent's answer in the shape it was asked for. */
function replies(result: Record<string, JsonValue>): Reply {
	return fauxAssistantMessage([fauxToolCall("reply", result)], { stopReason: "toolUse" });
}

async function steps(): Promise<readonly Step[]> {
	return (await planNow(w, h.workspace)).steps;
}

async function shelf(ctx: Ctx<PiRoamPrincipal>) {
	return ctx.get(Templates, {});
}

async function asPerson<T>(
	who: PagePerson,
	act: (can: Awaited<ReturnType<typeof shelf>>, ctx: Ctx<PiRoamPrincipal>) => Promise<T>,
): Promise<T> {
	return as(w, async (ctx) => act(await shelf(ctx), ctx), who);
}

async function keptFor(who: PagePerson) {
	return asPerson(who, async ({ kept }, ctx) => until(kept, () => true, ctx));
}
