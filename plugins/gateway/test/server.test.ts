import assert from "node:assert/strict";
import { it } from "node:test";
import {
	type Ctx,
	BACKGROUND_CONTEXT as context,
	type PiRoamPrincipal,
	until,
	Workspace,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import { CredentialSignIn, flowOf } from "@earendil-works/pi-roam/v1/auth";
import { builtInModelProviders, type ProviderId } from "@earendil-works/pi-roam/v1/providers";
import { ids, modelProviderCases, person, refused, within } from "@earendil-works/pi-roam/v1/testing";
import { GatewayKind, type NextRoute } from "../contract.ts";
import { HEAVY, must, world } from "./world.ts";

modelProviderCases("gateway", async (t) => {
	const w = await world(t);
	const reader = await person(w.server, { name: "Ann" }, context);
	const outsider = await person(w.server, { name: "Bo" }, context);

	await w.asOwner(async (ctx) => {
		const share = must(withTicks(await ctx.get(Workspace, { workspace: w.home }), "share"));
		await share.setRole({ party: { kind: "person", person: reader.person }, role: "viewer" }, ctx);
	});

	const { session, workspace } = await w.session();

	return {
		host: w.server.host,
		Kind: GatewayKind,
		workspace,
		provider: w.gateway,
		maker: w.owner,
		reader,
		outsider,
		agent: { kind: "worker", session },
	};
});

it("offers an alias as its first provider's model, and not one no provider runs", async (t) => {
	const w = await world(t);

	await w.gatewayAs(async (ref, ctx) => {
		await ref.addAlias({ alias: ids.model("light-1") }, ctx);
		await must(ref.refreshModels)({}, ctx);
		const { rows } = await until(ref.models, (list) => list.rows.length > 0, within("the models", ctx));

		assert.deepEqual(
			rows.map(({ model, name }) => [model, name]),
			[["heavy-1", "heavy-1 (Model first-large)"]],
		);

		await ref.pin({ provider: w.second.provider }, ctx);

		await until(
			ref.models,
			(list) => list.rows[0]?.name === "heavy-1 (Model second-large)",
			within("the pinned provider's model", ctx),
		);
	});
});

it("rests a provider by hand until its limit resets, and wakes it", async (t) => {
	const w = await world(t);
	const { provider } = w.first;

	await w.gatewayAs(async (ref, ctx) => {
		await ref.setProvider({ provider, resets: "utc-month" }, ctx);
		await ref.rest({ provider }, ctx);
		const [rest] = await until(ref.resting, (rests) => rests.length > 0, within("the rest", ctx));
		const now = new Date();
		assert.deepEqual([rest?.until, rest?.cause], [Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1), "hand"]);

		await ref.wake({ provider }, ctx);
		await until(ref.resting, (rests) => rests.length === 0, within("the wake", ctx));
	});
});

it("removes a provider with its models and its pin", async (t) => {
	const w = await world(t);

	await w.gatewayAs(async (ref, ctx) => {
		await ref.pin({ provider: w.first.provider }, ctx);
		await ref.removeProvider({ provider: w.first.provider }, ctx);
		const setup = await until(ref.setup, ({ providers }) => providers.length === 1, within("the removal", ctx));

		assert.deepEqual(setup.aliases, [
			{ alias: HEAVY, models: [{ provider: w.second.provider, model: ids.model("second-large") }] },
		]);

		assert.equal(setup.pinned, null);
	});
});

it("refuses a gateway behind a gateway, a provider nobody has, and a pin outside its providers", async (t) => {
	const w = await world(t);
	const missing = "01a2b01a-6bc2-7273-9778-e201307598e8" as ProviderId;

	await w.gatewayAs(async (ref, ctx) => {
		await refused(ref.addProvider({ provider: w.gateway }, ctx), "invalid", "unroutable");
		await assert.rejects(ref.addProvider({ provider: missing }, ctx));
		await refused(ref.pin({ provider: missing }, ctx), "invalid", "notAProvider");
	});
});

it("routes to one of Roam's own providers as it was signed in, and not once it has custom settings", async (t) => {
	const w = await world(t);
	const { session, workspace } = await w.session();
	const Kind = must(builtInModelProviders().find(({ name }) => name === "pi.providers.openai"));
	const model = ids.model("gpt-5.4");

	const provider = await w.asOwner(async (ctx) => {
		const attempt = await signedIn(flowOf(Kind), "sk-test-of-openai", ctx);
		const make = must(withTicks(await ctx.get(Workspace, { workspace: w.home }), "make"));

		return (await make.makeThing({ kind: Kind.name, name: "OpenAI", input: { attempt } }, ctx))
			.thing as string as ProviderId;
	});

	await w.gatewayAs(async (ref, ctx) => {
		await ref.setModel({ alias: HEAVY, provider, model }, ctx);
		await ref.pin({ provider }, ctx);
	});

	const route = async (...tried: ProviderId[]): Promise<NextRoute> =>
		w.server.host.root(
			async (ctx) => {
				const ref = await ctx.get(GatewayKind.contract, { workspace, thing: w.gateway });

				return must(withTicks(ref, "run")).route({ alias: HEAVY, tried }, ctx);
			},
			context,
			{ principal: { kind: "worker", session } },
		);

	const plain = await route();
	assert.ok(plain.kind === "route");
	assert.deepEqual([plain.route.provider, plain.route.auth.auth.apiKey], [provider, "sk-test-of-openai"]);

	await w.asOwner(async (ctx) => {
		const ref = await ctx.get(Kind.contract, { workspace: w.home, thing: provider });
		await must(withTicks(ref, "configure")).setHeader({ name: "x-team", value: "mine" }, ctx);
	});

	const custom = await route();
	assert.ok(custom.kind === "route");
	assert.equal(custom.route.provider, w.first.provider);

	assert.deepEqual(await route(w.first.provider, w.second.provider), {
		kind: "none",
		reasons: ["OpenAI: it has custom settings, which Roam lets only its own requests use"],
	});
});

/** Signs in to `flow` with an API key, as a person's page does; the finished attempt. */
async function signedIn(flow: ReturnType<typeof flowOf>, key: string, ctx: Ctx<PiRoamPrincipal>) {
	const signIn = await ctx.get(CredentialSignIn, {});
	const attempt = await signIn.start({ flow, method: "api_key" }, ctx);

	const asked = await until(
		signIn.attempt,
		(now) => now?.status !== "working" || now.prompt !== null,
		within("the key's question", ctx),
	);

	assert.ok(asked?.status === "working" && asked.prompt !== null);
	await signIn.answer({ prompt: asked.prompt.prompt, value: key }, ctx);
	await until(signIn.attempt, (now) => now?.status === "done", within("the sign-in", ctx));

	return attempt;
}
