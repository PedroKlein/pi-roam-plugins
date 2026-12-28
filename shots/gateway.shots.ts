import { cp, readFile, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { dirname, join } from "node:path";
import { it, type TestContext } from "node:test";
import { fileURLToPath } from "node:url";
import {
	BACKGROUND_CONTEXT as context,
	type KindName,
	sessionOf,
	until,
	Workspace,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import type { ProviderId } from "@earendil-works/pi-roam/v1/providers";
import { makeThing, makeWorkspace, Things } from "@earendil-works/pi-roam/v1/server";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import { ids, targetPath, within } from "@earendil-works/pi-roam/v1/testing";
import { GatewayKind } from "../plugins/gateway/contract.ts";
import { type Answering, fails, HEAVY, must, says } from "../plugins/gateway/test/world.ts";
import { folderNamed, homeWith, PHONE, type Stage, stage, WINDOW } from "./stage.ts";

const BACKEND = "pedroklein.test-backend.backend" as KindName;

const ANSWER =
	"The last three orders failed because the payment form sends the price in euros and `orders-api` expects cents. I fixed the form and added a test.";

const PROVIDERS = [
	{ name: "Work", models: ["Large 4", "Medium 4", "Small 4"] },
	{ name: "Bedrock", models: ["Large 4 (EU)", "Medium 4 (EU)", "Small 4 (EU)"] },
	{ name: "OpenRouter", models: ["Large 4", "Medium 4", "Small 4"] },
	{ name: "Personal", models: ["Large 4", "Medium 4", "Small 4"] },
] as const;

/** Which of a provider's models each alias runs on, and on which providers. */
const ALIASES = {
	"heavy-1": { model: 0, on: [0, 1, 2, 3] },
	"medium-1": { model: 1, on: [0, 1, 2] },
	"light-1": { model: 2, on: [1, 2] },
	"light-2": { model: 2, on: [2, 3] },
} as const;

async function endpoint(t: TestContext, answer: Answering): Promise<string> {
	const http = createServer((request, response) => {
		request.resume();

		request.on("end", () => {
			answer(response, request);
		});
	});

	await new Promise<void>((listening) => {
		http.listen(0, "127.0.0.1", listening);
	});

	t.after(() => {
		http.closeAllConnections();
		http.close();
	});

	return `http://127.0.0.1:${String((http.address() as AddressInfo).port)}/v1`;
}

/** The tests' provider, its models named as they are asked for. */
async function backend(t: TestContext): Promise<string> {
	const folder = await folderNamed(t, "gateway-backend");
	await cp(fileURLToPath(new URL("../testing/gateway-backend/", import.meta.url)), folder, { recursive: true });
	const server = join(folder, "server.ts");
	await writeFile(server, (await readFile(server, "utf8")).replace(/`Model .*`/, "id"));

	return folder;
}

async function gateway(t: TestContext, height: number) {
	const at = await stage(t, "gateway", { more: [await backend(t)], viewport: { ...WINDOW, height } });
	const { page, pi } = at;
	const { home } = await homeWith(at, "Storefront", ["ok"]);
	const by = { kind: "person", person: page.as.person } as const;
	const providers: ProviderId[] = [];

	for (const [nth, { name, models }] of PROVIDERS.entries()) {
		const baseUrl = await endpoint(t, nth === 0 ? fails(402, "Monthly budget used up") : says(ANSWER));
		const input = { baseUrl, key: "key", models: models.map((model) => ids.model(model)) };

		const made = await (await page.server.client(page.as, context)).root(async (ctx) => {
			const make = must(withTicks(await ctx.get(Workspace, { workspace: home }), "make"));

			return make.makeThing({ kind: BACKEND, name, input }, ctx);
		}, context);

		providers.push(made.thing as string as ProviderId);
	}

	const thing = await page.server.host.root(
		async (ctx) =>
			(
				await makeThing(
					await ctx.get(Things, {}),
					GatewayKind,
					{ workspace: home, name: "Model gateway", input: {}, by },
					ctx,
				)
			).thing,
		context,
	);

	await (await page.server.client(page.as, context)).root(async (ctx) => {
		const ref = must(withTicks(await ctx.get(GatewayKind.contract, { workspace: home, thing }), "configure", "read"));

		for (const [alias, { model, on }] of Object.entries(ALIASES)) {
			for (const nth of on) {
				const provider = must(providers[nth]);

				await ref.setModel(
					{ alias: ids.model(alias), provider, model: ids.model(PROVIDERS[nth].models[model]) },
					ctx,
				);
			}
		}

		await until(ref.models, ({ rows }) => rows.length === Object.keys(ALIASES).length, within("the aliases", ctx));
	}, context);

	const session = await page.server.host.root(async (ctx) => {
		const input = { model: { provider: thing, model: HEAVY, thinking: "off" } } as const;

		const made = await makeWorkspace(
			await ctx.get(Things, {}),
			SessionWorkspace,
			{ workspace: home, name: "Failed orders", input, by },
			ctx,
		);

		return sessionOf(made.workspace);
	}, context);

	await page.open(targetPath([pi, home, session], { kind: "workspace", workspace: session }));
	await at.say("Why did the last three orders fail?", "added a test.");

	return { at, open: async () => page.open(targetPath([pi, home], { kind: "thing", workspace: home, thing })) };
}

async function openAlias({ browser, press }: Stage): Promise<void> {
	const row = `document.querySelector('[data-gateway-row="heavy-1"]')`;
	await browser.wait(`${row}?.innerText.includes("Bedrock")`);

	if (!(await browser.evaluate<boolean>(`${row}.querySelector("[data-gateway-cell]") !== null`))) {
		await press('[data-gateway-alias="heavy-1"]');
	}

	await browser.wait(`${row}.innerText.includes("Resting until")`);
}

it("a session on an alias, the aliases and the providers", async (t) => {
	const { at, open } = await gateway(t, 640);
	const { shot, press, reads } = at;
	await shot("session");
	await open();
	await openAlias(at);
	await at.browser.call("Input.dispatchMouseEvent", { type: "mouseMoved", x: 5, y: 5 });
	await shot("aliases");
	await press('[data-gateway-tab="providers"]');
	await reads("Monthly budget used up");
	await shot("providers");
	await press('[data-gateway-open="Bedrock"]');
	await at.browser.settled('[role="dialog"]');
	await shot("provider");
});

it("the settings file", async (t) => {
	const { at, open } = await gateway(t, 480);
	const { shot, press, reads, type } = at;
	const folder = await folderNamed(t, "dotfiles");
	const home = process.env["HOME"];
	process.env["HOME"] = dirname(folder);

	t.after(() => {
		process.env["HOME"] = home;
	});

	await open();
	await openAlias(at);
	await press("[data-gateway-file]");
	await at.browser.settled('[role="dialog"]');
	await type("input[data-gateway-file-path]", "~/dotfiles/gateway.json");
	await at.browser.enter();
	await reads("~/dotfiles/gateway.json", "[data-gateway-file]");
	await at.browser.wait(`document.querySelector('[role="dialog"]') === null`);
	await shot("file");
});

it("the aliases on a phone", async (t) => {
	const { at, open } = await gateway(t, 640);
	await open();
	await at.size(PHONE);
	await at.browser.colorScheme("dark");
	await openAlias(at);
	await at.shot("phone");
});
