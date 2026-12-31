// A place has one coordinator, also a Private one or an archived one.
import assert from "node:assert/strict";
import { afterEach, it } from "node:test";
import {
	BACKGROUND_CONTEXT as context,
	type SessionId,
	Workspace,
	type WorkspaceId,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import { type PagePerson, person } from "@earendil-works/pi-roam/v1/testing";
import { Desk, PlaceCoordinator } from "../contract.ts";
import {
	archive,
	as,
	chat,
	endWorld,
	must,
	newWorld,
	say,
	script,
	sessionCalled,
	start,
	talkWith,
	type World,
} from "./world.ts";

let w: World | undefined;

const started = async (...args: Parameters<typeof newWorld>): Promise<World> => {
	w = await newWorld(...args);

	return w;
};

afterEach(async () => {
	if (w !== undefined) {
		await endWorld(w);
		w = undefined;
	}
});

const make = async (world: World, who: PagePerson, session: SessionId): Promise<unknown> =>
	as(world, who, async (ctx) =>
		must(withTicks(await ctx.get(Workspace, { workspace: session as string as WorkspaceId }), "make")).makeThing(
			{ kind: Desk.name, name: "Coordinator", input: {} },
			ctx,
		),
	);

const archivedIn = async (world: World, who: PagePerson) =>
	as(world, who, async (ctx) => (await ctx.get(PlaceCoordinator, { place: world.place })).archived({}, ctx));

it("lets a place have one coordinator, and another once that is gone", async () => {
	const world = await started([]);
	const second = await chat(world, "Second");
	await assert.rejects(make(world, world.owner, second), /A place has one coordinator, and there is "Main" already/);
	await assert.rejects(make(world, world.owner, world.session), /A place has one coordinator/);

	await as(world, world.owner, async (ctx) => {
		const own = await ctx.get(Workspace, { workspace: world.session as string as WorkspaceId });
		await must(withTicks(own, "move")).removeThing({ thing: world.desk }, ctx);
	});

	await make(world, world.owner, second);
	assert.deepEqual(world.server.errors, []);
});

it("tells nobody of someone's Private coordinator", async () => {
	const world = await started([], undefined, { shared: false });
	const bea = await person(world.server, { name: "Bea", in: [world.place], role: "editor" }, context);
	const theirs = await chat({ ...world, owner: bea }, "Second");
	await make(world, bea, theirs);
	await archive(world, world.session, true);
	assert.equal(await archivedIn(world, bea), null);
	assert.equal((await archivedIn(world, world.owner))?.session, world.session);
});

it("knows an archived coordinator, and tells it what a thread did meanwhile once it is back", async () => {
	const world = await started(
		["First.", "Second."],
		[script(start({ name: "T", task: "Do T." })), "Started.", "Heard one.", "Heard two."],
	);

	await say(world, world.session, "Go.");
	await talkWith(world, world.session, "Heard one.");
	assert.equal(await archivedIn(world, world.owner), null);
	await archive(world, await chat(world, "Other"), true);
	await archive(world, world.session, true);
	const archived = await archivedIn(world, world.owner);
	assert.deepEqual([archived?.session, archived?.name], [world.session, "Main"]);
	const thread = await sessionCalled(world, "T");
	await say(world, thread, "More.");
	await talkWith(world, thread, "Second.");
	await archive(world, world.session, false);
	assert.match(await talkWith(world, world.session, "Heard two."), /<report>\nSecond\.\n<\/report>/);
	assert.deepEqual(world.server.errors, []);
});
