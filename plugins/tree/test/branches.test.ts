// What a person does with a session's branches, on its worker with a scripted model: where each starts, what its model
// reads, and what a copy, a summary and a worktree come to.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, it } from "node:test";
import { fileURLToPath } from "node:url";
import {
	type Ctx,
	BACKGROUND_CONTEXT as context,
	type PiRoamPrincipal,
	until,
	type WithTicks,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import { type MachineId, ThisDevice } from "@earendil-works/pi-roam/v1/environments";
import type { ConversationKey } from "@earendil-works/pi-roam/v1/harness";
import { OneThing } from "@earendil-works/pi-roam/v1/server";
import {
	builtInPlugin,
	ids,
	ROOT_CONVERSATION,
	TEST_MODEL_PROVIDER,
	type TestHarness,
	type TestServer,
	testHarness,
	testServer,
} from "@earendil-works/pi-roam/v1/testing";
import { fauxAssistantMessage, fauxText, fauxToolCall } from "@earendil-works/pi-roam/v1/worker";
import { type Branch, Tree } from "../contract.ts";

const ROOT = fileURLToPath(new URL("../", import.meta.url));

let t: TestServer;
let h: TestHarness;
let machine: MachineId;
let folder: string;
let requests: string[];
let answer: (request: string) => string | Promise<string>;

beforeEach(async () => {
	folder = join(realpathSync(mkdtempSync(join(tmpdir(), "tree-"))), "shop");
	git(tmpdir(), "init", "-q", folder);
	writeFileSync(join(folder, "a.txt"), "a");
	git(folder, "add", ".");
	git(folder, "-c", "user.name=Ana", "-c", "user.email=ana@example.com", "commit", "-qm", "a");

	t = await testServer({ plugins: [ROOT, TEST_MODEL_PROVIDER], bases: "installed" }, context);

	machine = await t.host.root(
		async (ctx) => (await ctx.get(OneThing, { kind: ThisDevice.name })).thing.value as MachineId,
		context,
	);

	h = await workingIn(folder);
	requests = [];
	answer = () => "Done.";

	h.respond(
		Array.from({ length: 12 }, () => async (request) => {
			requests.push(JSON.stringify(request));

			return fauxAssistantMessage([fauxText(await answer(requests.at(-1) ?? ""))]);
		}),
	);
});

afterEach(async () => {
	try {
		await h.close(context);
	} finally {
		await t.close(context);
		rmSync(join(folder, ".."), { recursive: true, force: true });
	}
});

it("starts a branch before a message and after an answer, and keeps what was there", async () => {
	await h.ask("Use Postgres", context);
	await h.ask("Add an index", context);

	const [root] = await branches(
		([main]) => main?.turns.length === 2 && main.turns.every(({ answeredAt }) => answeredAt !== undefined),
	);

	assert.deepEqual(saidIn(root), ["Use Postgres", "Add an index"]);

	const first = await act(async (tree, ctx) =>
		tree.before({ conversation: ROOT_CONVERSATION, turn: turnOf(root, 0) }, ctx),
	);

	const again = await act(async (tree, ctx) =>
		tree.before({ conversation: ROOT_CONVERSATION, turn: turnOf(root, 1) }, ctx),
	);

	const after = await act(async (tree, ctx) =>
		tree.after({ conversation: ROOT_CONVERSATION, turn: turnOf(root, 0) }, ctx),
	);

	assert.equal(first.said, "Use Postgres");
	assert.equal(again.said, "Add an index");

	await say(first.conversation, "Use Redis");
	await say(again.conversation, "Partition the table");
	const all = await branches((now) => now[2]?.turns.length === 1);
	assert.deepEqual(all.map(saidIn), [["Use Postgres", "Add an index"], ["Use Redis"], ["Partition the table"], []]);
	assert.equal(all[1]?.from, undefined);
	assert.equal(all[2]?.from?.conversation, ROOT_CONVERSATION);
	assert.deepEqual(all[3]?.from, all[2].from);
	assert.equal(all[3].conversation, after.conversation);

	assert.doesNotMatch(requests[2] ?? "", /Use Postgres/);
	assert.match(requests[3] ?? "", /Use Postgres.*Partition the table/);
	assert.doesNotMatch(requests[3] ?? "", /Add an index/);
});

it("branches off a branch, before a message it has from where it started", async () => {
	await h.ask("One", context);
	await h.ask("Two", context);
	const [root] = await branches(([main]) => main?.turns.length === 2);

	const side = await act(async (tree, ctx) =>
		tree.after({ conversation: ROOT_CONVERSATION, turn: turnOf(root, 1) }, ctx),
	);

	await say(side.conversation, "Three");

	const further = await act(async (tree, ctx) =>
		tree.before({ conversation: side.conversation, turn: turnOf(root, 1) }, ctx),
	);

	await say(further.conversation, "Two, better");
	assert.match(requests.at(-1) ?? "", /One.*Two, better/);
	assert.doesNotMatch(requests.at(-1) ?? "", /Three/);
});

it("says while a left branch still works, and names a branch until the name is taken away", async () => {
	await h.ask("One", context);
	const [root] = await branches(([main]) => main?.turns.length === 1);

	const side = await act(async (tree, ctx) =>
		tree.after({ conversation: ROOT_CONVERSATION, turn: turnOf(root, 0) }, ctx),
	);

	const wait = Promise.withResolvers<string>();
	answer = async () => wait.promise;
	const said = say(side.conversation, "Two");
	await branches((now) => now[1]?.working === true && now[0]?.working === false);
	wait.resolve("Done.");
	await said;
	await branches((now) => now[1]?.working === false && now[1].turns[0]?.answeredAt !== undefined);

	await act(async (tree, ctx) => tree.rename({ conversation: side.conversation, name: " Redis " }, ctx));
	await branches((now) => now[1]?.name === "Redis");
	await h.restart(context);
	await branches((now) => now[1]?.name === "Redis" && now[1].turns.length === 1);
	await act(async (tree, ctx) => tree.rename({ conversation: side.conversation, name: "" }, ctx));
	await branches((now) => now[1] !== undefined && now[1].name === undefined);
});

it("brings a summary of what is left into the new branch, for its model", async () => {
	await h.ask("One", context);
	await h.ask("Try a cache", context);
	const [root] = await branches(([main]) => main?.turns.length === 2);

	const { conversation } = await act(async (tree, ctx) =>
		tree.before({ conversation: ROOT_CONVERSATION, turn: turnOf(root, 1) }, ctx),
	);

	answer = () => "The cache was too slow.";
	await act(async (tree, ctx) => tree.summarize({ left: ROOT_CONVERSATION, to: conversation }, ctx));
	assert.match(requests.at(-1) ?? "", /Try a cache/);
	assert.doesNotMatch(requests.at(-1) ?? "", /\[user\] [^[]*One/);

	answer = () => "Done.";
	await say(conversation, "Go on without it");
	assert.match(requests.at(-1) ?? "", /The cache was too slow\..*Go on without it/);
	const now = await branches((all) => all[1]?.turns.length === 1);
	assert.deepEqual(saidIn(now[1]), ["Go on without it"]);
});

it("finds words in messages and answers, also in a branch the chat left", async () => {
	answer = (request) => (request.includes("Try Redis") ? "Redis can expire keys\nby itself." : "Done.");
	await h.ask("Index the expiry column (a.b)", context);
	const [root] = await branches(([main]) => main?.turns.length === 1);

	const { conversation } = await act(async (tree, ctx) =>
		tree.before({ conversation: ROOT_CONVERSATION, turn: turnOf(root, 0) }, ctx),
	);

	await say(conversation, "Try Redis");
	const [, side] = await branches((now) => now[1]?.turns[0]?.answeredAt !== undefined);
	const find = async (words: string) => act(async (tree, ctx) => tree.find({ words }, ctx));

	assert.deepEqual(await find("EXPIR"), [
		{ turn: turnOf(root, 0), message: { before: "Index the ", match: "expir", after: "y column (a.b)" } },
		{ turn: turnOf(side, 0), answer: { before: "Redis can ", match: "expir", after: "e keys by itself." } },
	]);

	assert.equal((await find("(a.b)")).length, 1);
	assert.deepEqual(await find("a+b"), []);
	assert.deepEqual(await find("person="), [], "not what Roam tells the model");
});

it("hides a branch until it is brought back", async () => {
	await h.ask("One", context);

	const at = async (hidden: boolean) =>
		act(async (tree, ctx) => tree.hide({ conversation: ROOT_CONVERSATION, hidden }, ctx));

	await at(true);
	await branches(([main]) => main?.hiddenAt !== undefined && main.turns.length === 1);
	await at(false);
	await branches(([main]) => main?.hiddenAt === undefined);
});

it("describes and measures a branch without what it shares with the others", async () => {
	await h.ask("Shared", context);
	await h.ask("Use Postgres", context);
	const [root] = await branches(([main]) => main?.turns.length === 2);

	const { conversation } = await act(async (tree, ctx) =>
		tree.after({ conversation: ROOT_CONVERSATION, turn: turnOf(root, 0) }, ctx),
	);

	const part = { conversation, others: [ROOT_CONVERSATION] };

	await assert.rejects(
		act(async (tree, ctx) => tree.describe(part, ctx)),
		/adds no message/,
	);

	assert.deepEqual(await act(async (tree, ctx) => tree.measure(part, ctx)), { cost: 0, files: [] });

	h.respond([
		fauxAssistantMessage([fauxToolCall("write", { path: "compose.yml", content: "" })], { stopReason: "toolUse" }),
		fauxAssistantMessage([fauxText("Done.")]),
		(request) => {
			requests.push(JSON.stringify(request));

			return fauxAssistantMessage([fauxText("## Did\n- Added `Redis`\n## Result\n- No cleanup\n## Open")]);
		},
	]);

	await say(conversation, "Try Redis");
	const { did, result, open } = await act(async (tree, ctx) => tree.describe(part, ctx));
	assert.deepEqual({ did, result, open }, { did: ["Added Redis"], result: ["No cleanup"], open: [] });
	assert.match(requests.at(-1) ?? "", /Try Redis/);
	assert.doesNotMatch(requests.at(-1) ?? "", /Shared|Use Postgres/);
	assert.deepEqual((await act(async (tree, ctx) => tree.measure(part, ctx))).files, ["compose.yml"]);
});

it("copies a chat up to an answer into an empty session, once", async () => {
	await h.ask("One", context);
	await h.ask("Two", context);
	const [root] = await branches(([main]) => main?.turns.length === 2);

	const piece = await act(async (tree, ctx) =>
		tree.copy({ conversation: ROOT_CONVERSATION, turn: turnOf(root, 0), start: 0 }, ctx),
	);

	await assert.rejects(
		act(async (tree, ctx) => tree.fill({ start: 0, ...piece }, ctx)),
		/has a chat already/,
	);

	const other = await testHarness(t, { plugins: [ROOT] }, context);

	try {
		const read: string[] = [];

		other.respond([
			(request) => {
				read.push(JSON.stringify(request));

				return fauxAssistantMessage([fauxText("Done.")]);
			},
		]);

		await act(async (tree, ctx) => tree.fill({ start: 0, ...piece }, ctx), other);
		await other.ask("Three", context);
		assert.match(read[0] ?? "", /One.*Done\..*Three/);
		assert.doesNotMatch(read[0] ?? "", /Two/);
	} finally {
		await other.close(context);
	}
});

it("copies a side branch with one very long message, in pieces", async () => {
	await h.ask("One", context);
	await h.ask("Two", context);
	const [root] = await branches(([main]) => main?.turns.length === 2);

	const { conversation } = await act(async (tree, ctx) =>
		tree.after({ conversation: ROOT_CONVERSATION, turn: turnOf(root, 0) }, ctx),
	);

	const long = "né 🙂 ".repeat(20_000);
	await say(conversation, long);
	const all = await branches((now) => now[1]?.turns[0]?.answeredAt !== undefined);
	const turn = turnOf(all[1], 0);
	const other = await testHarness(t, { plugins: [ROOT] }, context);

	try {
		const read: string[] = [];

		other.respond([
			(request) => {
				read.push(JSON.stringify(request));

				return fauxAssistantMessage([fauxText("Done.")]);
			},
		]);

		let pieces = 0;

		for (let start = 0, last = false; !last; pieces++) {
			const piece = await act(async (tree, ctx) => tree.copy({ conversation, turn, start }, ctx));
			await act(async (tree, ctx) => tree.fill({ start, ...piece }, ctx), other);
			start += piece.text.length;
			last = piece.last;
		}

		assert.ok(pieces > 1);
		await other.ask("Three", context);
		const [heard = ""] = read;
		assert.ok(heard.includes(long.trim()));
		assert.match(heard, /One/);
		assert.doesNotMatch(heard, /Two/);
	} finally {
		await other.close(context);
	}
});

it("adds a worktree at the last commit, beside the repository and in a bare clone's folder", async () => {
	assert.equal(await act(async (tree, ctx) => tree.inRepository({ conversation: ROOT_CONVERSATION }, ctx)), true);

	const made = await act(async (tree, ctx) =>
		tree.addWorktree({ conversation: ROOT_CONVERSATION, name: "Partition the Sessões table!" }, ctx),
	);

	assert.equal(made.folder, `${folder}-partition-the-sessoes-table`);
	assert.ok(existsSync(join(made.folder, "a.txt")));
	assert.equal(git(made.folder, "branch", "--show-current"), "partition-the-sessoes-table");

	const again = await act(async (tree, ctx) =>
		tree.addWorktree({ conversation: ROOT_CONVERSATION, name: "Partition the Sessões table!" }, ctx),
	);

	assert.equal(again.folder, `${folder}-partition-the-sessoes-table-2`);
	assert.equal(git(again.folder, "branch", "--show-current"), "partition-the-sessoes-table-2");

	const takeBack = async (worktree: string) =>
		act(async (tree, ctx) => tree.removeWorktree({ conversation: ROOT_CONVERSATION, folder: worktree }, ctx));

	await takeBack(again.folder);
	assert.ok(!existsSync(again.folder));
	assert.equal(git(folder, "branch", "--list", "*-2"), "");

	writeFileSync(join(made.folder, "new.txt"), "new");
	await assert.rejects(takeBack(made.folder), /contains modified or untracked files/);
	assert.ok(existsSync(join(made.folder, "new.txt")));

	const clone = join(folder, "..", "clone");
	git(folder, "clone", "-q", "--bare", folder, join(clone, ".git"));
	git(clone, "worktree", "add", "-q", "--detach", "main");
	const other = await workingIn(join(clone, "main"));

	try {
		const beside = await act(
			async (tree, ctx) => tree.addWorktree({ conversation: ROOT_CONVERSATION, name: "Try Redis" }, ctx),
			other,
		);

		assert.equal(beside.folder, join(clone, "try-redis"));
	} finally {
		await other.close(context);
	}
});

const workingIn = async (at: string): Promise<TestHarness> =>
	testHarness(
		t,
		{ plugins: [ROOT, builtInPlugin("environments")], location: { machine, folder: ids.folder(at) } },
		context,
	);

function git(at: string, ...args: readonly string[]): string {
	return execFileSync("git", [...args], { cwd: at, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
}

const saidIn = (branch: Branch | undefined): string[] | undefined => branch?.turns.map(({ said }) => said);

function turnOf(branch: Branch | undefined, index: number): Branch["turns"][number]["entry"] {
	const turn = branch?.turns[index];
	assert.ok(turn !== undefined);

	return turn.entry;
}

async function say(conversation: ConversationKey, text: string): Promise<void> {
	const open = await h.harness(context);
	const author = { kind: "person", person: ids.person("ana"), name: "Ana" } as const;
	const id = await open.submit(conversation, { text, requestId: text, author }, context);
	await (await open.durable.submission(id, context))?.wait(context);
}

async function branches(found: (now: readonly Branch[]) => unknown): Promise<readonly Branch[]> {
	return h.host.root(async (ctx) => {
		const tree = withTicks(await ctx.get(Tree, { session: h.session }), "read");
		assert.ok(tree !== undefined);

		return until(tree.branches, (now) => Boolean(found(now)), ctx);
	}, context);
}

type Configured = WithTicks<typeof Tree, ["read", "configure"]>;

/** What a person who may configure the session does to its tree. */
async function act<R>(run: (tree: Configured, ctx: Ctx<PiRoamPrincipal>) => Promise<R>, at = h): Promise<R> {
	return at.host.root(async (ctx) => {
		const tree = withTicks(await ctx.get(Tree, { session: at.session }), "read", "configure");
		assert.ok(tree !== undefined);

		return run(tree, ctx);
	}, context);
}
