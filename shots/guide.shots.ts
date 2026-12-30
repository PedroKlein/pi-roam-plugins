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
import { folderNamed, homeWith, pluginFolder, type Stage, script, stage, WINDOW } from "./stage.ts";

const VIEW = { ...WINDOW, width: 1440, height: 900 };
const SESSION = { ...WINDOW, width: 1440, height: 802 };
const TOUR = ["ask", "plan", "artifacts", "mockups", "guard", "annotate", "adhd", "tree"];
const ADDED = [...TOUR, "titles", "themes", "web", "gateway", "sandboxes", "browser", "places"];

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

const GROUPS = {
	questions: [
		{
			label: "Places",
			prompt: "Which places should I make?",
			type: "multi",
			context: "Each gets its repos. You can add and change them later.",
			options: [
				{ label: "Shop", description: "storefront, orders-api and mailer, all in acme.", recommended: true },
				{ label: "Website", description: "docs and blog, both in acme.", recommended: true },
				{ label: "Tools", description: "dotfiles and scripts, both your own." },
			],
		},
	],
	meanwhile: "I read what each place can hold",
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
	await browser.wait(`document.querySelector('[data-row="sandboxes"][data-standing="needsDocker"]')`);
	await browser.wait(`document.querySelector('[data-guide] [data-picture="ready"] img')?.complete`);
	await shot("first");
	await size(VIEW);
	await page.open(pathOf("sandboxes"));
	await browser.wait(`document.querySelector("[data-check-again]:not(:disabled)")`);
	await shot("sandboxes");
	await shows("guard", "guard");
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

for (const scheme of ["light", "dark"] as const) {
	it(`takes the tour in a ${scheme} Pi`, async (t) => {
		const { page, press, shot, browser } = await guide(t, SESSION, TOUR);
		const features = [{ name: "prefers-color-scheme", value: scheme }];
		await browser.call("Emulation.setEmulatedMedia", { features });
		await page.open(pathOf());
		await press("[data-play-demo]");
		const rings = async (say: string) => browser.wait(`document.querySelector('[data-guide-ring="${say}"]')`);

		await rings("explainThis");

		if (scheme === "light") {
			await shot("explain");
		}

		await press('[data-guide-jump="guard"]');
		await rings("forAWhile");
		await press("[data-guide-next]");
		await rings("sayNo");
		await shot(scheme === "light" ? "demo" : "demo-dark");
	});
}

it("compares the pictures in the tour", async (t) => {
	const { page, press, shot, browser } = await guide(t, SESSION, TOUR);
	await page.open(pathOf());
	await press("[data-play-demo]");
	await browser.wait(`document.querySelector('[data-guide-ring="explainThis"]')`);
	await press("[data-guide-next]");
	await press('[data-ask-details="Redis"]');
	await press('[data-ask-show="all"]');
	await browser.wait(`document.querySelector('[data-guide-ring="pickThere"]')`);
	await browser.wait(`document.querySelectorAll("[data-ask-picture] svg").length === 2`);
	await shot("compare");
});

/** A scripted model gives `answers`, as the model of every new session. */
async function runsOn(
	page: Stage["page"],
	pi: WorkspaceId,
	answers: Parameters<typeof testModelProvider>[1]["script"],
): Promise<void> {
	const provider = await testModelProvider(
		page.server,
		{ workspace: pi, by: page.as, script: answers, name: "Agent" },
		context,
	);

	const model = { provider, model: ids.model("faux-1"), thinking: "off" as const };

	await (await page.server.client(page.as, context)).root(async (ctx) => {
		const { list } = await ctx.get(ThingsList, { workspace: pi, kind: SessionDefaultsKind.name, from: "here" });
		const [row] = (await until(list, ({ rows }) => rows.length > 0, ctx)).rows;
		const at = { workspace: pi, thing: row?.thing as IdOf<typeof SessionDefaultsKind> };
		await withTicks(await ctx.get(SessionDefaultsKind.contract, at), "edit")?.setFields({ model }, ctx);
	}, context);
}

it("sets up a gateway with an agent", async (t) => {
	const { page, pi, press, reads, shot, browser } = await guide(t, SESSION, ["ask", "gateway"]);
	const by = { kind: "person", person: page.as.person } as const;

	const answers = await page.server.host.root(async (ctx) => {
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

		const lines = [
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

		return lines;
	}, context);

	await runsOn(page, pi, answers);
	await page.open(pathOf("gateway"));
	await press("[data-setup-gateway]");
	await browser.wait(`document.querySelector('[data-guide-step="choose"]')`);
	await reads("who goes first");
	await shot("setup");
});

it("makes places with an agent", async (t) => {
	const { page, pi, press, reads, shot, browser } = await guide(t, SESSION, ["ask", "places"]);

	await runsOn(page, pi, [
		script(step("choose"), `return await tools.pedroklein__ask__tools__ask(${JSON.stringify(GROUPS)});`),
		"A place knows its repos, its rules and what was decided last week, so a new session doesn't start from nothing.\n\nThis device has seven repos. I only guess from their names which belong together, so tell me if I'm wrong.",
		script(step("name"), step("end")),
		"Your places are ready.",
	]);

	await page.open(pathOf("places"));
	await press("[data-setup-places]");
	await browser.wait(`document.querySelector('[data-guide-step="choose"]')`);
	await reads("start from nothing");
	await shot("places");
	await press("[data-ask-decide]");
	await browser.wait(`document.querySelector('[data-guide-step="end"]')`);
	await press("[data-guide-open]");
	await reads("Projects", "h1");
});
