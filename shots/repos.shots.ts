import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { it } from "node:test";
import { BACKGROUND_CONTEXT as context, withTicks } from "@earendil-works/pi-roam/v1";
import { makeThing, Things } from "@earendil-works/pi-roam/v1/server";
import { targetPath } from "@earendil-works/pi-roam/v1/testing";
import { ReadsKind } from "../plugins/repos/contract.ts";
import { LIB, SHOP, shopMachine } from "../plugins/repos/test/shop.ts";
import { homeWith, script, stage } from "./stage.ts";

const ANSWER = "50 lines. The limit sits in the cart library, so the shop can’t raise it by itself.";

const OTHERS = {
	reads: [
		{ by: "github.com/acme/storefront", repo: "github.com/acme/design-system", reason: "Buttons and forms." },
		{ by: "github.com/acme/warehouse", repo: LIB, version: "v1.3.0", reason: "How a cart becomes an order." },
	],
};

const PRIVATE = {
	reads: [{ by: SHOP, repo: "github.com/northwind/pricing", reason: "How discounts are worked out." }],
};

it("a repo added while answering, the page a version later, and the list kept in the repo", async (t) => {
	const machine = await shopMachine();
	t.after(machine.close);
	const at = await stage(t, "repos", { viewport: { width: 1200, height: 620, phone: false } });

	const work = script(
		call("add", { repo: LIB, version: "1.2.0", reason: "The cart. Read it before you change checkout." }),
		call("search", { repo: LIB, text: "LIMIT" }),
		call("note", { repo: LIB, text: "A cart holds 50 lines at most. It refuses more without an error." }),
	);

	const { home, session, open } = await homeWith(at, "Shop", [work, ANSWER], machine.shop);

	const thing = await at.page.server.host.root(async (ctx) => {
		const by = { kind: "person", person: at.page.as.person } as const;
		const place = { workspace: home, name: "Repos", input: {}, by };

		return (await makeThing(await ctx.get(Things, {}), ReadsKind, place, ctx)).thing;
	}, context);

	await open(await session("Cart limit"));
	await at.say("How many lines can a cart hold? Check the library’s code.", ANSWER);
	await at.shot("session");

	const shared = join(machine.folder, "shared");
	await mkdir(shared);

	const load = async (list: object): Promise<void> => {
		await writeFile(join(shared, "repos.json"), JSON.stringify(list));

		await (await at.page.server.client(at.page.as, context)).root(async (ctx) => {
			const files = withTicks(await ctx.get(ReadsKind.contract, { workspace: home, thing }), "files");
			await files?.load({ folder: shared }, ctx);
		}, context);
	};

	await load(OTHERS);
	await machine.dependsOn("1.3.0");
	await at.page.open(targetPath([at.pi, home], { kind: "thing", workspace: home, thing }));
	await at.reads("shop now uses 1.3.0.");
	await at.shot("page");

	await machine.dependsOn("1.2.0");
	await machine.publish(SHOP);
	await machine.publish(LIB);
	await load(PRIVATE);
	await at.reads("northwind/pricing");
	await at.size({ width: 1200, height: 760, phone: false });
	await at.choose("Keep in this repo");
	await at.reads("so it stays in Roam");
	await at.shot("keep");
	await at.choose("Move to the repo");
	await at.reads("not committed yet");
	await at.size({ width: 1200, height: 620, phone: false });
	await at.shot("file");
});

function call(tool: string, args: object): string {
	return `await tools.pedroklein__repos__reads__${tool}(${JSON.stringify(args)});`;
}
