// A review as an agent and a person work on it, on a real server and a real session's worker with a scripted model.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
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
	ThingsList,
	until,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import { type MachineId, ThisDevice } from "@earendil-works/pi-roam/v1/environments";
import { OneThing } from "@earendil-works/pi-roam/v1/server";
import {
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
import { ReviewKind } from "../contract.ts";

const ROOT = fileURLToPath(new URL("../", import.meta.url));

const LINK = {
	id: "moved-link",
	title: "A moved link goes unnoticed",
	who: "You, when Stow links the file again",
	breaks: "Changes to the file do nothing until Pi restarts",
	file: "settings.ts",
	line: 2,
	fixes: [
		{ title: "Look at the file once a second", lines: 20 },
		{ title: "Watch every folder on the way", lines: 140 },
	],
};

const FOLDER = {
	id: "folder-gone",
	title: "The folder disappears while Pi runs",
	breaks: "The file can't be read, as agents say at length. ".repeat(12),
	file: "settings.ts",
	fixes: [{ title: "Watch the parent folder", lines: 120 }],
	leave: "Nobody deletes their dotfiles folder",
};

const KEY = {
	id: "key-shown",
	title: "Viewers can read the key",
	breaks: "The key leaks",
	risk: "security",
	fixes: [{ title: "Leave the key out", lines: 3 }],
	leave: "You have no viewers",
};

let t: TestServer;
let h: TestHarness;
let owner: PagePerson;
let repo: string;

beforeEach(async () => {
	repo = mkdtempSync(join(tmpdir(), "findings-"));
	git("init", "-q");
	git("remote", "add", "origin", "git@github.com:Acme/shop.git");
	writeFileSync(join(repo, "settings.ts"), "one\ntwo\n");
	t = await testServer({ plugins: [ROOT, TEST_MODEL_PROVIDER], bases: "installed" }, context);

	const machine = await t.host.root(
		async (ctx) => (await ctx.get(OneThing, { kind: ThisDevice.name })).thing.value as MachineId,
		context,
	);

	const plugins = [ROOT, builtInPlugin("environments")];
	h = await testHarness(t, { plugins, location: { machine, folder: ids.folder(repo) } }, context);
	owner = await machineOwner(t, context);
});

afterEach(async () => {
	try {
		await h.close(context);
	} finally {
		await t.close(context);
		rmSync(repo, { recursive: true });
	}
});

describe("a review", () => {
	it("tells the agent about the repo, and people what it found", async () => {
		const started = await run(start());
		assert.equal(started["repo"], "github.com/Acme/shop");
		assert.deepEqual(started["left"], []);
		assert.deepEqual(started["rules"], { proof: true, hold: true, ask: true });

		assert.equal((await run(report([LINK, FOLDER])))["open"], 2);
		const { review } = await seen();
		assert.deepEqual([review.told, review.round, review.done], [true, 1, false]);
		assert.deepEqual(idsOf(review.findings), ["moved-link", "folder-gone"]);
	});

	it("lets only people choose, and the agent fix only what they chose", async () => {
		await run(start());
		await run(report([LINK, FOLDER]));
		assert.match(await refused(call("fixed", { id: "moved-link", added: 15, removed: 3 })), /Nobody chose to fix/);

		assert.deepEqual(idsOf(await decide(async (can, ctx) => can.settle({}, ctx))), ["moved-link"]);
		assert.match(await refused(call("fixed", { id: "folder-gone", added: 15, removed: 3 })), /Nobody chose to fix/);

		assert.match(
			await promptAfter(),
			/- moved-link: A moved link goes unnoticed \(settings\.ts:2\)\. Fix: Look at the file once a second, about 20 lines\./,
		);

		assert.equal((await run(call("fixed", { id: "moved-link", added: 67, removed: 3 })))["said"], 20);
		assert.doesNotMatch(await promptAfter(), /moved-link/);
		assert.equal((await seen()).memory.fixed, 1);
	});

	it("takes the fix and the reason a person gives", async () => {
		await run(start());
		await run(report([LINK, FOLDER]));

		await decide(async (can, ctx) => {
			await can.choose({ id: "moved-link", choice: { fix: 1 } }, ctx);
			await can.choose({ id: "folder-gone", choice: { why: "I never move it" } }, ctx);

			return can.settle({}, ctx);
		});

		assert.match(await promptAfter(), /Watch every folder on the way, about 140 lines/);
		const [left] = (await seen()).memory.left;
		assert.deepEqual([left?.id, left?.why, left?.said], ["folder-gone", "I never move it", true]);
	});

	it("waits for a person where security is at stake, unless they turned that off", async () => {
		await run(start());
		await run(report([KEY]));
		const settle = async () => decide(async (can, ctx) => can.settle({}, ctx));
		await assert.rejects(settle, /Choose what to do about "Viewers can read the key" first/);
		await decide(async (can, ctx) => can.rule({ rule: "ask", on: false }, ctx));
		assert.deepEqual(await settle(), []);
		assert.equal((await seen()).review.done, true);
	});

	it("ends when nothing was found", async () => {
		await run(start());
		await run(report([]));
		assert.deepEqual([(await seen()).review.told, (await seen()).review.findings], [true, []]);
	});

	it("looks a second time only once people chose, and keeps the rounds apart", async () => {
		await run(start());
		await run(report([LINK]));
		assert.match(await refused(report([FOLDER], { again: true })), /People still choose/);
		await decide(async (can, ctx) => can.settle({}, ctx));
		await run(call("fixed", { id: "moved-link", added: 67, removed: 3 }));
		await run(report([{ ...FOLDER, from: "moved-link" }], { again: true }));

		const { review } = await seen();
		assert.equal(review.round, 2);

		assert.deepEqual(
			review.findings.map(({ id, round }) => [id, round]),
			[
				["moved-link", 1],
				["folder-gone", 2],
			],
		);

		assert.match(await refused(report([LINK])), /settled already/);
	});
});

describe("what was left in a repo", () => {
	it("is told to the next review, and left again", async () => {
		await leaveFolder();
		const { left } = (await run(start())) as { left: unknown };

		assert.deepEqual(left, [
			{ id: "folder-gone", title: FOLDER.title, why: "Nobody deletes their dotfiles folder", changed: false },
		]);

		const { leave: _leave, ...again } = FOLDER;
		await run(report([again]));
		assert.deepEqual(await decide(async (can, ctx) => can.settle({}, ctx)), []);
	});

	it("may come up again once its file changed", async () => {
		await leaveFolder();
		writeFileSync(join(repo, "settings.ts"), "one\ntwo\nthree\n");
		const { left } = (await run(start())) as { left: { changed: boolean }[] };

		assert.deepEqual(
			left.map(({ changed }) => changed),
			[true],
		);

		const { leave: _leave, ...again } = FOLDER;
		await run(report([again]));
		assert.deepEqual(idsOf(await decide(async (can, ctx) => can.settle({}, ctx))), ["folder-gone"]);
		assert.deepEqual((await seen()).memory.left, []);
	});

	it("looks at its file in the folder that was reviewed", async () => {
		const folder = join(repo, "other");
		mkdirSync(folder);
		execFileSync("git", ["init", "-q"], { cwd: folder });
		writeFileSync(join(folder, "settings.ts"), "one\n");

		const changed = async () => {
			const { left } = (await run(call("start", { title: "Other", folder }))) as { left: { changed: boolean }[] };

			return left.map((each) => each.changed);
		};

		const leave = async (more: object) => {
			await run(report([FOLDER], more));
			await decide(async (can, ctx) => can.finish({}, ctx));
		};

		assert.deepEqual(await changed(), []);
		await leave({});
		assert.deepEqual(await changed(), [false]);
		await leave({ folder });
		assert.deepEqual(await changed(), [false]);
		writeFileSync(join(folder, "settings.ts"), "two\n");
		assert.deepEqual(await changed(), [true]);
	});

	it("goes when a person brings it back, and says who uses the repo", async () => {
		await leaveFolder();

		await decide(async (can, ctx) => {
			await can.bringBack({ id: "folder-gone" }, ctx);

			return can.who({ text: "Me, on two Macs" }, ctx);
		});

		const started = await run(start());
		assert.deepEqual([started["left"], started["usedBy"]], [[], "Me, on two Macs"]);
	});
});

async function leaveFolder(): Promise<void> {
	await run(start());
	await run(report([FOLDER]));
	await decide(async (can, ctx) => can.finish({}, ctx));
}

function git(...args: readonly string[]): void {
	execFileSync("git", args, { cwd: repo });
}

function call(tool: string, args: object): string {
	return `return await tools.pedroklein__findings__review__${tool}(${JSON.stringify(args)});`;
}

function start(): string {
	return call("start", { title: "Last commit" });
}

function report(findings: readonly object[], more: object = {}): string {
	return call("report", { findings, ...more });
}

function idsOf(findings: readonly { readonly id: string }[]): string[] {
	return findings.map(({ id }) => id);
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

async function run(code: string): Promise<Record<string, unknown>> {
	const result = await script(`return "<<" + JSON.stringify(await (async () => { ${code} })()) + ">>";`);
	const json = /<<(.*)>>/s.exec(result)?.[1];
	assert.ok(json !== undefined, result);

	return JSON.parse(json) as Record<string, unknown>;
}

async function refused(code: string): Promise<string> {
	return script(`try { await (async () => { ${code} })(); } catch (error) { return error.message; } return "taken";`);
}

/** The next request's prompt, as far as the plugin writes it. */
async function promptAfter(): Promise<string> {
	h.respond([says("Yes.")]);
	await h.ask("Anything left?", context);

	return h.sections().get("pedroklein-findings") ?? "";
}

async function asOwner<T>(fn: (ctx: Ctx<PiRoamPrincipal>) => Promise<T>): Promise<T> {
	return (await t.client(owner, context)).root(fn, context);
}

async function reviewAs(ctx: Ctx<PiRoamPrincipal>) {
	const { list } = await ctx.get(ThingsList, { workspace: h.workspace, kind: ReviewKind.name, from: "" });
	const row = (await until(list, (now) => now.rows.length > 0, within("the review", ctx))).rows.at(-1);
	const review = row === undefined ? undefined : idOf(ReviewKind, row);
	assert.ok(review !== undefined);

	return ctx.get(ReviewKind.contract, { workspace: h.workspace, thing: review });
}

async function seen() {
	return asOwner(async (ctx) => {
		const can = withTicks(await reviewAs(ctx), "read");
		assert.ok(can !== undefined);
		const memory = await until(can.memory, () => true, ctx);

		return { review: can.review.value, memory };
	});
}

type Decide = NonNullable<Awaited<ReturnType<typeof deciding>>>;

async function deciding(ctx: Ctx<PiRoamPrincipal>) {
	return withTicks(await reviewAs(ctx), "decide");
}

async function decide<T>(act: (can: Decide, ctx: Ctx<PiRoamPrincipal>) => Promise<T>): Promise<T> {
	return asOwner(async (ctx) => {
		const can = await deciding(ctx);
		assert.ok(can !== undefined);

		return act(can, ctx);
	});
}
