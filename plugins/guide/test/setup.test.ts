// Setting up a gateway or places with an agent, on a scripted model: it may change what it was given and nothing else.
import assert from "node:assert/strict";
import { afterEach, it } from "node:test";
import { fileURLToPath } from "node:url";
import {
	BACKGROUND_CONTEXT as context,
	type KindName,
	type ThingId,
	Workspace,
	type WorkspaceId,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import { makeThing, Things } from "@earendil-works/pi-roam/v1/server";
import { callAnswer, ids, TEST_MODEL_PROVIDER, testModelProvider } from "@earendil-works/pi-roam/v1/testing";
import { BackendKind } from "../../../testing/gateway-backend/contract.ts";
import { as, folderOfPlugin, must, newHome, newWorld, runOf, stageOf, talkWith, type World, write } from "./world.ts";

const BACKEND = fileURLToPath(new URL("../../../testing/gateway-backend/", import.meta.url));
const PROFILE = "pedroklein.places.profile" as KindName;
const GATEWAY = "pedroklein.gateway.gateway" as KindName;

let w: World | undefined;

afterEach(async () => {
	await w?.server.close(context);
	w = undefined;
});

it("explains, asks and names the models of the one gateway it was given", async () => {
	const world = await newWorld([folderOfPlugin("gateway"), BACKEND, TEST_MODEL_PROVIDER]);
	w = world;
	const { server, owner, pi } = world;
	const by = { kind: "person", person: owner.person } as const;

	const gatewayCalled = async (name: string): Promise<ThingId> =>
		as(world, owner, async (ctx) => {
			const make = must(withTicks(await ctx.get(Workspace, { workspace: pi }), "make"));

			return (await make.makeThing({ kind: GATEWAY, name, input: {} }, ctx)).thing;
		});

	const gateway = await gatewayCalled("Models");
	const other = await gatewayCalled("Other");

	const work = await server.host.root(async (ctx) => {
		const input = { baseUrl: "http://127.0.0.1:1", key: "test", models: [ids.model("Large 4")] };

		return (await makeThing(await ctx.get(Things, {}), BackendKind, { workspace: pi, name: "Work", input, by }, ctx))
			.thing;
	}, context);

	const named = (at: ThingId) =>
		`await tools.pedroklein__gateway__gateway__set_model(${JSON.stringify({ gateway: at, alias: "heavy-1", provider: work, model: "Large 4" })})`;

	const step = (to: string) => `await tools.pedroklein__guide__run__step({ step: "${to}" });`;

	const script = [
		callAnswer("codemode", { code: step("choose") }),
		"Which provider should answer first?",
		callAnswer("codemode", { code: `${step("name")} ${named(gateway)}; ${step("end")}` }),
		"heavy-1 runs on Large 4.",
		callAnswer("codemode", {
			code: `return ${named(other)}.then(() => "changed it", (error) => "refused: " + error);`,
		}),
		"I tried.",
	];

	const provider = await testModelProvider(server, { workspace: pi, by: owner, script }, context);
	const home = await newHome(world, owner);

	const session = await as(world, owner, async (ctx) => {
		const model = {
			provider,
			model: ids.model("faux-1"),
			thinking: "off" as const,
		};

		const made = await (await stageOf(home, ctx)).setUp({ setup: { kind: "gateway", thing: gateway }, model }, ctx);
		const share = must(withTicks(await ctx.get(Workspace, { workspace: pi }), "share"));
		await share.setRole({ party: { kind: "agent", session: made }, role: "admin", thing: gateway }, ctx);

		return made;
	});

	await write(world, session, "Set up my model gateway.");
	const told = await talkWith(world, session, "Which provider should answer first?");
	assert.ok(told.includes(`the model gateway \`${gateway}\``), told);
	assert.equal(await as(world, owner, async (ctx) => (await runOf(session, ctx)).step.value), "choose");

	await write(world, session, "Work.");
	await talkWith(world, session, "heavy-1 runs on Large 4.");
	assert.equal(await as(world, owner, async (ctx) => (await runOf(session, ctx)).step.value), "end");

	await write(world, session, "And the other one?");
	assert.match(await talkWith(world, session, "I tried."), /refused: /);
	assert.deepEqual(server.errors, []);
});

it("makes places in the one profile it was given", async () => {
	const world = await newWorld([folderOfPlugin("places"), TEST_MODEL_PROVIDER]);
	w = world;
	const { server, owner, pi } = world;

	const [place, other] = await as(world, owner, async (ctx) => {
		const make = must(withTicks(await ctx.get(Workspace, { workspace: pi }), "make"));

		const profile = async (name: string) =>
			(await make.makeWorkspace({ kind: PROFILE, name, input: {} }, ctx)).workspace;

		return [await profile("Projects"), await profile("Other")] as const;
	});

	const made = (workspace: WorkspaceId) =>
		`await tools.pedroklein__places__workstream__make(${JSON.stringify({ workspace, name: "Shop", repos: ["github.com/acme/shop"] })})`;

	const step = (to: string) => `await tools.pedroklein__guide__run__step({ step: "${to}" });`;

	const script = [
		callAnswer("codemode", { code: step("choose") }),
		"What do you work on?",
		callAnswer("codemode", { code: `${step("name")} ${made(place)}; ${step("end")}` }),
		"Shop is ready.",
		callAnswer("codemode", {
			code: `return ${made(other)}.then(() => "made it", (error) => "refused: " + error);`,
		}),
		"I tried.",
	];

	const provider = await testModelProvider(server, { workspace: pi, by: owner, script }, context);
	const home = await newHome(world, owner);

	const session = await as(world, owner, async (ctx) => {
		const model = { provider, model: ids.model("faux-1"), thinking: "off" as const };
		const started = await (await stageOf(home, ctx)).setUp({ setup: { kind: "places", place }, model }, ctx);
		const share = must(withTicks(await ctx.get(Workspace, { workspace: place }), "share"));
		await share.setRole({ party: { kind: "agent", session: started }, role: "editor" }, ctx);

		return started;
	});

	await write(world, session, "Help me set up places for my work.");
	assert.ok((await talkWith(world, session, "What do you work on?")).includes(`empty profile \`${place}\``));
	await write(world, session, "The shop.");
	await talkWith(world, session, "Shop is ready.");
	assert.equal(await as(world, owner, async (ctx) => (await runOf(session, ctx)).step.value), "end");

	await write(world, session, "And in the other one?");
	assert.match(await talkWith(world, session, "I tried."), /refused: /);
	assert.deepEqual(server.errors, []);
});
