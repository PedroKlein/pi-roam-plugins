// The demo in a real session, with the real Ask, Plan and Guard and the scripted agent.
import assert from "node:assert/strict";
import { mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, afterEach, it } from "node:test";
import { setTimeout } from "node:timers/promises";
import {
	BACKGROUND_CONTEXT as context,
	editor,
	until,
	Workspace,
	type WorkspaceId,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import { CodingApp } from "@earendil-works/pi-roam/v1/coding";
import { type PagePerson, person, within } from "@earendil-works/pi-roam/v1/testing";
import { GuideApp } from "../contract.ts";
import {
	answerFirst,
	as,
	folderOfPlugin,
	must,
	newHome,
	newWorld,
	runOf,
	stageOf,
	talkWith,
	type World,
	write,
} from "./world.ts";

// The practice folders of this file's demos, away from everyone else's.
const temporary = await mkdtemp(join(tmpdir(), "guide-test-"));
process.env["TMPDIR"] = temporary;

const practiceFolders = async () => (await readdir(temporary)).filter((name) => name.startsWith("guide-demo-"));

after(async () => rm(temporary, { recursive: true, force: true }));

let w: World | undefined;

afterEach(async () => {
	await w?.server.close(context);
	await Promise.all((await practiceFolders()).map(async (name) => rm(join(temporary, name), { recursive: true })));
	w = undefined;
});

async function play(...plugins: readonly string[]) {
	const world = await newWorld(plugins.map(folderOfPlugin));
	w = world;
	const home = await newHome(world, world.owner);

	const session = await as(world, world.owner, async (ctx) => (await stageOf(home, ctx)).demo({}, ctx));

	const reached = async (step: string) =>
		as(world, world.owner, async (ctx) =>
			until((await runOf(session, ctx)).step, (now) => now === step, within(step, ctx)),
		);

	await write(world, session, "Add a sign-in page to the shop.");

	return { world, home, session, reached };
}

it("goes from the question over the held delete to the end, whatever is written in between", async () => {
	const { world, session, reached } = await play("ask", "plan", "guard");

	await reached("ask");
	await talkWith(world, session, "I'm writing the tests");
	await write(world, session, "What is Postgres?");
	await talkWith(world, session, "Pick an answer in the form");
	await answerFirst(world, { answers: [{ picked: ["Postgres"] }] });
	await reached("guard");
	await answerFirst(world, null);
	await reached("end");
	await talkWith(world, session, "The old login stays, because you said no");
	await write(world, session, "And now?");
	await talkWith(world, session, "a real one does it");
	assert.deepEqual(world.server.errors, []);
});

it("plays only the plugins that are on", async () => {
	const { world, session, reached } = await play("ask");

	await reached("ask");
	await answerFirst(world, { answers: [{ picked: ["Redis"] }] });
	await reached("end");

	assert.doesNotMatch(
		await talkWith(world, session, "The sign-in page is in"),
		/^(?!pi\.system).*(?:failed|old login)/mu,
	);

	assert.deepEqual(world.server.errors, []);
});

it("makes an older place open in Guide, and leaves another choice alone", async () => {
	const { world, home } = await play("plan");
	const ben = await person(world.server, { name: "Ben", in: [world.pi], role: editor }, context);
	const chosen = await newHome(world, ben);
	const coding = { kind: "app", app: CodingApp } as const;

	const choose = async (who: PagePerson, workspace: WorkspaceId, opensWith: typeof coding | null) =>
		as(world, who, async (ctx) =>
			must(withTicks(await ctx.get(Workspace, { workspace }), "rename")).setOpensWith({ opensWith }, ctx),
		);

	await choose(world.owner, home, null);
	await choose(ben, chosen, coding);
	world.server = await world.server.restart(context);

	const opens = async (who: PagePerson, workspace: WorkspaceId, app: string) =>
		as(world, who, async (ctx) =>
			until(
				(await ctx.get(Workspace, { workspace })).info,
				({ opensWith }) => opensWith?.kind === "app" && opensWith.app === app,
				within(app, ctx),
			),
		);

	await opens(world.owner, home, GuideApp);
	await opens(ben, chosen, CodingApp);
	assert.deepEqual(world.server.errors, []);
});

it("deletes the practice folder with the demo", async () => {
	const { world, home, session, reached } = await play("plan");
	assert.equal((await practiceFolders()).length, 1);
	await reached("end");

	await as(world, world.owner, async (ctx) =>
		must(withTicks(await ctx.get(Workspace, { workspace: home }), "move")).removeWorkspace(
			{ workspace: session },
			ctx,
		),
	);

	const ends = Date.now() + 20_000;

	while (Date.now() < ends && (await practiceFolders()).length > 0) {
		await setTimeout(200);
	}

	assert.deepEqual(await practiceFolders(), []);
});

it("runs its small part for a plugin the agent has nothing to do with", async () => {
	const { world, session, reached } = await play("tree");
	await reached("end");
	await talkWith(world, session, "The sign-in page is in");
	assert.deepEqual(world.server.errors, []);
});

it("has no tour without any of its plugins", async () => {
	await assert.rejects(play("titles"), /needs one of the plugins it shows/);
});
