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
	participant,
	RequestInbox,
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
	person,
	TEST_MODEL_PROVIDER,
	type TestHarness,
	type TestServer,
	testHarness,
	testServer,
	within,
} from "@earendil-works/pi-roam/v1/testing";
import { fauxAssistantMessage, fauxText, fauxToolCall } from "@earendil-works/pi-roam/v1/worker";
import { ReviewKind } from "../contract.ts";
import { type GitHub, gitHub, type PullMade } from "./git-hub.ts";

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
let gh: GitHub | undefined;

beforeEach(async () => {
	repo = mkdtempSync(join(tmpdir(), "findings-"));
	git("init", "-q");
	git("remote", "add", "origin", "git@github.com:Acme/shop.git");
	writeFileSync(join(repo, "settings.ts"), "one\ntwo\n");
	git("-c", "user.name=Ada", "-c", "user.email=ada@example.com", "commit", "-q", "--allow-empty", "-m", "First");
	t = await testServer({ plugins: [ROOT, TEST_MODEL_PROVIDER], bases: "installed" }, context);

	const machine = await t.host.root(
		async (ctx) => (await ctx.get(OneThing, { kind: ThisDevice.name })).thing.value as MachineId,
		context,
	);

	const plugins = [ROOT, builtInPlugin("environments"), builtInPlugin("tools")];
	h = await testHarness(t, { plugins, location: { machine, folder: ids.folder(repo) } }, context);
	owner = await machineOwner(t, context);
});

afterEach(async () => {
	try {
		await h.close(context);
	} finally {
		await t.close(context);
		rmSync(repo, { recursive: true });
		gh?.close();
		gh = undefined;
	}
});

describe("a review", () => {
	it("shows agents its tools whole, which Roam does up to 6,000 characters", async () => {
		const shown = await script('return await api("pedroklein__findings__review");');
		assert.match(shown, /report/);
		assert.doesNotMatch(shown, /…/u, `${String(shown.length)} characters`);
	});

	it("tells the agent about the repo, and people what it found", async () => {
		await run(start());
		await run(report([]));
		assert.deepEqual([(await seen()).review.told, (await seen()).review.findings], [true, []]);

		const started = await run(start());
		assert.equal(started["repo"], "github.com/Acme/shop");
		assert.deepEqual(started["left"], []);
		assert.deepEqual(started["rules"], { proof: true, hold: true, ask: true });

		assert.equal((await run(report([LINK, FOLDER])))["open"], 2);
		const { review } = await seen();
		assert.deepEqual([review.told, review.round, review.done], [true, 1, false]);
		assert.deepEqual(idsOf(review.findings), ["moved-link", "folder-gone"]);
	});

	it("lets only people choose the fix or say why not, and the agent fix only what they chose", async () => {
		await run(start());
		await run(report([LINK, FOLDER]));
		assert.match(await refused(call("fixed", { id: "moved-link", added: 15, removed: 3 })), /Nobody chose to fix/);

		const chosen = await decide(async (can, ctx) => {
			await can.choose({ id: "moved-link", choice: { fix: 1 } }, ctx);
			await can.choose({ id: "folder-gone", choice: { why: "I never move it" } }, ctx);

			return can.settle({}, ctx);
		});

		assert.deepEqual(idsOf(chosen), ["moved-link"]);
		const [left] = (await seen()).memory.left;
		assert.deepEqual([left?.id, left?.why, left?.said], ["folder-gone", "I never move it", true]);
		assert.match(await refused(call("fixed", { id: "folder-gone", added: 15, removed: 3 })), /Nobody chose to fix/);

		assert.match(
			await promptAfter(),
			/- moved-link: A moved link goes unnoticed \(settings\.ts:2\)\. Fix: Watch every folder on the way, about 140 lines\./,
		);

		assert.equal((await run(call("fixed", { id: "moved-link", added: 67, removed: 3 })))["said"], 140);
		assert.doesNotMatch(await promptAfter(), /moved-link/);
		assert.equal((await seen()).memory.fixed, 1);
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

describe("a pull request", () => {
	it("gets the comments a person kept on someone else's, in one review", async () => {
		const on = at({ mine: false });
		const { pull } = (await run(start({ pull: 141 }))) as { pull: { by: string; mine: boolean } };
		assert.deepEqual([pull.by, pull.mine], ["marta", false]);
		const offLine = { ...KEY, id: "elsewhere", file: "settings.ts", line: 90, say: "And this one?" };
		const { leave: _leave, ...said } = offLine;
		await run(report([{ ...LINK, say: "Could it look again?" }, said, FOLDER]));

		await decide(async (can, ctx) => {
			await assert.rejects(async () => can.choose({ id: "moved-link", choice: { fix: 0 } }, ctx), /can't be done/);
			await can.choose({ id: "moved-link", choice: { say: "Could it look once a second?" } }, ctx);

			return can.settle({ approve: true }, ctx);
		});

		assert.deepEqual(on.posts(), [
			[
				"repos/Acme/shop/pulls/141/reviews",
				{
					commit_id: "abc123",
					event: "APPROVE",
					body: "`settings.ts`, line 90:\nAnd this one?",
					comments: [{ path: "settings.ts", line: 2, side: "RIGHT", body: "Could it look once a second?" }],
				},
			],
		]);

		const { review } = await seen();
		assert.deepEqual([review.done, review.findings.map(({ settled }) => settled)], [true, ["said", "said", "left"]]);
	});

	it("keeps the choices when GitHub refuses them", async () => {
		const on = at({ mine: false });
		await run(start({ pull: 141 }));
		await run(report([LINK]));
		on.breaks("gh: Validation Failed (HTTP 422)");
		const settle = async () => decide(async (can, ctx) => can.settle({}, ctx));
		await assert.rejects(settle, /Validation Failed/);
		assert.deepEqual([(await seen()).review.findings[0]?.settled, on.posts()], [undefined, []]);
		on.works();
		await settle();
		assert.equal(on.posts().length, 1);
	});

	it("has its comments answered once the fixes are pushed", async () => {
		const on = at({ mine: true, threads: [["11", "Look again?"]], comments: [["12", "Use a queue?"]] });
		const { pull } = (await run(start({ pull: 142 }))) as { pull: { comments: { id: string; by: string }[] } };
		assert.deepEqual(idsOf(pull.comments), ["11", "12"]);
		assert.match(await refused(report([{ ...LINK, comment: "99" }])), /comment that the review doesn't have/);

		const queue = { ...FOLDER, id: "queue", comment: "12", say: "It would, but it is small." };
		const other = { ...FOLDER, id: "thread", comment: "11", say: "Every second now." };
		await run(report([{ ...LINK, comment: "11" }, queue, other]));
		assert.deepEqual(idsOf(await decide(async (can, ctx) => can.settle({}, ctx))), ["moved-link"]);
		assert.match(await promptAfter(), /Then push to pull request 142/);

		await bash("git init -q --bare there && git push ./there HEAD:main");
		assert.deepEqual(on.posts(), []);
		await run(call("fixed", { id: "moved-link", added: 20, removed: 0 }));

		assert.deepEqual(on.posts(), [
			["repos/Acme/shop/issues/142/comments", { body: "> Use a queue?\n\nIt would, but it is small." }],
			["repos/Acme/shop/pulls/142/comments/11/replies", { body: "Every second now." }],
		]);
	});

	it("can't be written on by anyone but the owner, whose agents can't either", async () => {
		at({ mine: false });
		await run(start({ pull: 141 }));
		await run(report([LINK]));

		const guest = await person(t, { name: "Ana", in: [h.workspace], role: participant }, context);

		await assert.rejects(
			async () =>
				(await t.client(guest, context)).root(async (ctx) => {
					await (await deciding(ctx))?.settle({}, ctx);
				}, context),
			/Only the owner/,
		);
	});
});

describe("the Inbox", () => {
	it("holds a review with something to choose until somebody chose", async () => {
		await run(start());
		await run(report([FOLDER]));
		assert.deepEqual(await inbox(), []);
		await run(report([LINK]));
		assert.deepEqual(await inbox(), ["2 findings, 1 worth a look"]);
		await run(report([KEY]));
		assert.equal((await inbox()).length, 1);

		await decide(async (can, ctx) => {
			await can.choose({ id: "key-shown", choice: {} }, ctx);

			return can.settle({}, ctx);
		});

		assert.deepEqual(await inbox(), []);
	});
});

describe("what was left in a repo", () => {
	it("is told to the next review and left again, until a person brings it back", async () => {
		await leaveFolder();
		const { left } = (await run(start())) as { left: unknown };

		assert.deepEqual(left, [
			{ id: "folder-gone", title: FOLDER.title, why: "Nobody deletes their dotfiles folder", changed: false },
		]);

		const { leave: _leave, ...again } = FOLDER;
		await run(report([again]));
		assert.deepEqual(await decide(async (can, ctx) => can.settle({}, ctx)), []);

		await decide(async (can, ctx) => {
			await can.bringBack({ id: "folder-gone" }, ctx);

			return can.who({ text: "Me, on two Macs" }, ctx);
		});

		const started = await run(start());
		assert.deepEqual([started["left"], started["usedBy"]], [[], "Me, on two Macs"]);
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

function start(more: object = {}): string {
	return call("start", { title: "Last commit", ...more });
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

async function bash(command: string): Promise<void> {
	assert.match(await script(`return await tools.bash(${JSON.stringify({ command })});`), /^Script completed/);
}

function at(pull: PullMade): GitHub {
	gh = gitHub(pull);

	return gh;
}

/** The rows that wait for the owner. */
async function inbox(): Promise<string[]> {
	return asOwner(async (ctx) => {
		const { rows } = await (await ctx.get(RequestInbox, {})).actionablePage({ limit: 10 }, ctx);

		return rows.map(({ description }) => description);
	});
}
