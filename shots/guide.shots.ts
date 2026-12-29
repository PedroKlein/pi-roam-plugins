import { it, type TestContext } from "node:test";
import {
	BACKGROUND_CONTEXT as context,
	type IdOf,
	type PersonId,
	ThingsList,
	until,
	type WorkspaceId,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import { makeThing, Things } from "@earendil-works/pi-roam/v1/server";
import { SessionDefaultsKind } from "@earendil-works/pi-roam/v1/sessions";
import { callAnswer, ids, testModelProvider, type Viewport } from "@earendil-works/pi-roam/v1/testing";
import { GatewayKind } from "../plugins/gateway/contract.ts";
import { GuideApp } from "../plugins/guide/contract.ts";
import type { PluginId } from "../plugins/guide/src/catalog.ts";
import { BackendKind } from "../testing/gateway-backend/contract.ts";
import { folderNamed, homeWith, PHONE, pluginFolder, script, stage, WINDOW } from "./stage.ts";

const VIEW = { ...WINDOW, width: 1440, height: 900 };
const SESSION = { ...WINDOW, width: 1440, height: 802 };
const ADDED = ["ask", "plan", "tree", "annotate", "guard", "titles", "themes", "web", "gateway"];

const pathOf = (id?: PluginId): string => `/${id === undefined ? "" : `-/${id}`}?app=${GuideApp}`;

const guide = async (t: TestContext, viewport: Viewport, more = ADDED) =>
	stage(t, "guide", { more: [...more.map(pluginFolder), pluginFolder("../testing/gateway-backend")], viewport });

const backend = (workspace: WorkspaceId, name: string, by: { readonly kind: "person"; readonly person: PersonId }) => {
	const input = { baseUrl: "http://127.0.0.1:1", key: "k", models: [ids.model("Large 4"), ids.model("Small 4")] };

	return { workspace, name, input, by };
};

const step = (to: string) => `await tools.pedroklein__guide__run__step({ step: "${to}" });`;

const FIRST = {
	questions: [
		{
			label: "First",
			prompt: "Which provider should answer first?",
			type: "single",
			context: "The other one takes over when the first hits a limit or is down.",
			options: [
				{ label: "Work", description: "Large 4 and Small 4. Paid by your company.", recommended: true },
				{ label: "Personal", description: "Large 4 and Small 4. Your own plan, with a monthly limit." },
			],
		},
	],
	meanwhile: "I check which models both have",
};

it("shows what is here and what is missing, and one plugin", async (t) => {
	const { page, pi, browser, shot, size } = await guide(t, VIEW);
	const by = { kind: "person", person: page.as.person } as const;

	await page.server.host.root(async (ctx) => {
		const things = await ctx.get(Things, {});

		for (const name of ["Work", "Personal"]) {
			await makeThing(things, BackendKind, backend(pi, name, by), ctx);
		}
	}, context);

	const shows = async (name: string, id?: PluginId) => {
		await page.open(pathOf(id));
		await browser.wait(`document.querySelector('[data-guide] [data-picture="ready"] img')?.complete`);
		await shot(name);
	};

	await size({ ...VIEW, height: 1880 });
	await page.open(pathOf());
	await browser.wait(`document.querySelector('[data-guide] [data-picture="ready"] img')?.complete`);
	await shot("first");
	await size({ ...VIEW, height: 1320 });
	await shows("gateway", "gateway");
	await shows("sandboxes", "sandboxes");
	await size(VIEW);
	await shows("guard", "guard");
	await size(PHONE);
	await page.open(pathOf());
	await browser.wait(`document.querySelector('[data-guide] [data-picture="ready"] img')?.complete`);
	await shot("phone");
});

it("a command that waits", async (t) => {
	const at = await guide(t, WINDOW, ["guard"]);
	const push = "git fetch origin && git rebase origin/main && git push --force-with-lease origin feat/refunds";
	const answers = [callAnswer("bash", { command: push }), "Done."];
	const { session, open } = await homeWith(at, "payments-api", answers, await folderNamed(t, "payments-api"));
	await open(await session("Refund endpoint"));
	await at.browser.wait(`document.querySelector('[contenteditable="true"]')`);
	await at.browser.type('[contenteditable="true"]', "Rebase the refunds branch on main and push it.");
	await at.browser.click('button[aria-label="Send"]');
	await at.reads("Allow once");

	await at.browser.evaluate(`(() => {
		let card = document.querySelector("[data-guard-command]");
		while (!card.innerText.includes("Waiting for")) card = card.parentElement;
		card.dataset.card = "";
	})()`);

	await at.shot("card", "[data-card]");
});

it("plays the demo", async (t) => {
	const { page, press, reads, shot, browser } = await guide(t, SESSION, ["ask", "plan", "tree", "guard"]);
	await page.open(pathOf());
	await press("[data-play-demo]");
	await browser.wait(`document.querySelector('[data-guide-step="ask"]')`);
	await reads("I'm writing the tests");
	await shot("ask");
	await press('[data-ask-option="Postgres"] [role="radio"]');
	await press("[data-ask-send]");

	await browser.wait(
		`document.querySelector('[data-guide-step="guard"]') && document.querySelector("[data-guard-deny]")`,
	);

	await shot("demo");
	await press("[data-guide-skip]");
	await browser.wait(`document.querySelector('[data-guide-step="end"]')`);
	await reads("because you said no");
	await shot("end");
});

it("sets up a gateway with an agent", async (t) => {
	const { page, pi, press, reads, shot, browser } = await guide(t, SESSION, ["ask", "gateway"]);
	const by = { kind: "person", person: page.as.person } as const;

	const chosen = await page.server.host.root(async (ctx) => {
		const things = await ctx.get(Things, {});

		const { thing: gateway } = await makeThing(
			things,
			GatewayKind,
			{ workspace: pi, name: "Models", input: {}, by },
			ctx,
		);

		const [work, personal] = await Promise.all(
			["Work", "Personal"].map(
				async (name) => (await makeThing(things, BackendKind, backend(pi, name, by), ctx)).thing,
			),
		);

		const set = (alias: string, provider: string | undefined, model: string) =>
			`await tools.pedroklein__gateway__gateway__set_model(${JSON.stringify({ gateway, alias, provider, model })});`;

		const answers = [
			script(step("choose"), `return await tools.pedroklein__ask__tools__ask(${JSON.stringify(FIRST)});`),
			"A gateway gives your models names of its own, such as `heavy-1` for hard work and `light-1` for quick work. When a provider hits its limit, the next one answers and your session goes on.\n\nYou are signed in to Work and Personal, so I only need to know who goes first.",
			script(
				step("name"),
				set("heavy-1", work, "Large 4"),
				set("heavy-1", personal, "Large 4"),
				set("light-1", work, "Small 4"),
				set("light-1", personal, "Small 4"),
				step("end"),
			),
			"Your gateway is ready. `heavy-1` runs on Large 4 and `light-1` on Small 4, at Work first and then at Personal. Pick `heavy-1` in the model picker of your next session.",
		];

		const provider = await testModelProvider(
			page.server,
			{ workspace: pi, by: page.as, script: answers, name: "Agent" },
			context,
		);

		return { provider, model: ids.model("faux-1"), thinking: "off" as const };
	}, context);

	await (await page.server.client(page.as, context)).root(async (ctx) => {
		const { list } = await ctx.get(ThingsList, { workspace: pi, kind: SessionDefaultsKind.name, from: "here" });
		const [row] = (await until(list, ({ rows }) => rows.length > 0, ctx)).rows;
		const at = { workspace: pi, thing: row?.thing as IdOf<typeof SessionDefaultsKind> };
		await withTicks(await ctx.get(SessionDefaultsKind.contract, at), "edit")?.setFields({ model: chosen }, ctx);
	}, context);

	await page.open(pathOf("gateway"));
	await press("[data-setup-gateway]");
	await browser.wait(`document.querySelector('[data-guide-step="choose"]')`);
	await reads("who goes first");
	await shot("setup");
	await press('[data-ask-option="Work"] [role="radio"]');
	await press("[data-ask-send]");
	await browser.wait(`document.querySelector('[data-guide-step="end"]')`);
	await reads("gateway is ready");
	await shot("ready");
	await press("[data-guide-gateway]");
	await reads("heavy-1", "[data-gateway-page]");
});
