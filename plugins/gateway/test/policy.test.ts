import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { it } from "node:test";
import {
	BACKGROUND_CONTEXT as context,
	type KindName,
	PI_WORKSPACE,
	Workspace,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import { ModelProvider } from "@earendil-works/pi-roam/v1/providers";
import { ids, owner, refused, testServer } from "@earendil-works/pi-roam/v1/testing";
import { GatewayKind } from "../contract.ts";
import { BACKEND, must, PLUGINS } from "./world.ts";

it("can be made where a server's policy allows gateways and no other provider", async (t) => {
	const folder = await mkdtemp(join(tmpdir(), "pi-roam-policy-"));
	t.after(async () => rm(folder, { recursive: true, force: true }));

	const kinds = { [ModelProvider.name]: { make: "none" }, [GatewayKind.name]: { make: "kind" } };
	await writeFile(join(folder, "pi.json"), JSON.stringify({ kinds }), { mode: 0o600 });

	const server = await testServer({ plugins: PLUGINS, admin: { folder } }, context);
	t.after(async () => server.close(context));

	const make = async (kind: KindName, input: object): Promise<string> =>
		(await server.client(await owner(server, context), context)).root(async (ctx) => {
			const here = must(withTicks(await ctx.get(Workspace, { workspace: PI_WORKSPACE }), "make"));

			return (await here.makeThing({ kind, name: "Provider", input }, ctx)).thing;
		}, context);

	const backend = { baseUrl: "http://127.0.0.1:1/v1", key: "key", models: [ids.model("large")] };
	await refused(make(BACKEND, backend), "forbidden", "policyNoMake");
	assert.notEqual(await make(GatewayKind.name, {}), "");
});
