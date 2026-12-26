import assert from "node:assert/strict";
import { it } from "node:test";
import { fileURLToPath } from "node:url";
import { BACKGROUND_CONTEXT as context, Workspace, withTicks } from "@earendil-works/pi-roam/v1";
import { makeThing, Things } from "@earendil-works/pi-roam/v1/server";
import {
	owner,
	TEST_MODEL_PROVIDER,
	testHarness,
	testModelProvider,
	testServer,
} from "@earendil-works/pi-roam/v1/testing";
import { fauxAssistantMessage, fauxText, fauxToolCall } from "@earendil-works/pi-roam/v1/worker";
import { GatewayKind, type Rest, type Setup } from "../contract.ts";
import { must } from "./world.ts";

const ROOT = fileURLToPath(new URL("../", import.meta.url));

it("lets an agent with Admin fill a gateway, order it, pin and rest its providers", async (t) => {
	const server = await testServer({ plugins: [ROOT, TEST_MODEL_PROVIDER], bases: "installed" }, context);
	t.after(async () => server.close(context));
	const harness = await testHarness(server, { plugins: [ROOT] }, context);
	t.after(async () => harness.close(context));
	const by = await owner(server, context);

	const provider = async (name: string) =>
		testModelProvider(server, { workspace: harness.workspace, by, name }, context);

	const [work, home] = [await provider("Work"), await provider("Home")];

	const gateway = await server.host.root(async (ctx) => {
		const things = await ctx.get(Things, {});
		const source = { kind: "person", person: by.person } as const;
		const make = { workspace: harness.workspace, name: "Models", input: {}, by: source };
		const { thing } = await makeThing(things, GatewayKind, make, ctx);

		return thing;
	}, context);

	await (await server.client(by, context)).root(async (ctx) => {
		const share = must(withTicks(await ctx.get(Workspace, { workspace: harness.workspace }), "share"));
		const party = { kind: "agent", session: harness.session } as const;
		await share.setRole({ party, role: "admin", thing: gateway }, ctx);
	}, context);

	const code = `
		const call = (name, args) => tools["pedroklein__gateway__gateway__" + name](args);
		const gateway = "${gateway}";
		await call("set_model", { gateway, alias: "heavy-1", provider: "${work}", model: "faux-1" });
		await call("set_model", { gateway, alias: "heavy-1", provider: "${home}", model: "faux-thinking" });
		await call("set_model", { gateway, alias: "old", provider: "${home}", model: "faux-1" });
		await call("remove_alias", { gateway, alias: "old" });
		await call("set_provider", { gateway, provider: "${home}", position: 0, reserve: true, resets: "utc-day" });
		await call("pin", { gateway, provider: "${work}" });
		await call("rest", { gateway, provider: "${work}" });
		await call("rest", { gateway, provider: "${home}" });
		return JSON.stringify(await call("wake", { gateway, provider: "${home}" }));
	`;

	harness.respond([
		fauxAssistantMessage([fauxToolCall("codemode", { code })], { stopReason: "toolUse" }),
		fauxAssistantMessage([fauxText("Done.")]),
	]);

	assert.equal((await harness.ask("Set up a gateway.", context)).status, "done");
	const output = harness.results()[0]?.text ?? "";
	const { setup, resting } = JSON.parse(output.slice(output.indexOf("{"))) as { setup: Setup; resting: Rest[] };

	assert.deepEqual(setup, {
		providers: [
			{ provider: home, reserve: true, resets: "utc-day" },
			{ provider: work, reserve: false, resets: "after-hour" },
		],
		aliases: [
			{
				alias: "heavy-1",
				models: [
					{ provider: work, model: "faux-1" },
					{ provider: home, model: "faux-thinking" },
				],
			},
		],
		pinned: work,
	});

	assert.deepEqual(
		resting.map((rest) => rest.provider),
		[work],
	);
});
