import { it } from "node:test";
import {
	BACKGROUND_CONTEXT as context,
	Question,
	sessionOf,
	uuidv7,
	Workspace,
	type WorkspaceId,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import { raiseAsServer, Things } from "@earendil-works/pi-roam/v1/server";
import { SessionPresence } from "@earendil-works/pi-roam/v1/sessions";
import { callAnswer, person } from "@earendil-works/pi-roam/v1/testing";
import { Meeting, Mine } from "../plugins/pets/contract.ts";
import type { Drawn } from "../plugins/pets/src/pet.ts";
import { STARTERS } from "../plugins/pets/src/starters.ts";
import { type Home, homeWith, PHONE, type Stage, stage } from "./stage.ts";

const VIEW = { width: 1200, height: 720, phone: false } as const;

const ASKED = "Make the checkout copy shorter and friendlier.";

const SAID =
	"I shortened the four checkout steps and the error messages. The payment step now says what happens next instead of " +
	"listing every card we take, and the last step names the day the parcel arrives.";

const TOASTER: Drawn = {
	pet: 1,
	name: "Crumb",
	about: "A nervous toaster who jumps at every pop.",
	says: { calm: ["Was that the smoke alarm?", "I'm not burning anything. Today."], ask: ["POP! Sorry. A question."] },
	size: [22, 20],
	colours: [
		{ key: "k", hex: "#2b2233" },
		{ key: "w", hex: "#ffffff" },
		{ key: "r", hex: "#e2574c" },
		{ key: "d", hex: "#b53f3a" },
		{ key: "l", hex: "#f59a8b" },
		{ key: "s", hex: "#cfd6de" },
		{ key: "b", hex: "#e8b56a" },
		{ key: "c", hex: "#b97a3b" },
	],
	outline: "k",
	gait: "hop",
	parts: [
		{
			name: "toast",
			at: [6, 1],
			rows: [".cccccccc.", "cbbbbbbbbc", "cbbbbbbbbc", "cbbbbbbbbc", "cbbbbbbbbc"],
			moves: "bounce",
			when: { sleep: { at: [6, 4] }, calm: { at: [6, 3] } },
		},
		{ name: "foot", at: [4, 18], mirror: true, moves: "step", rows: ["ddd", "ddd"] },
		{
			name: "body",
			at: [2, 6],
			rows: [".rrrrrrrrrrrrrrrr.", ...Array.from({ length: 10 }, () => "rrrrrrrrrrrrrrrrdd"), "dddddddddddddddddd"],
		},
		{ name: "shine", at: [4, 8], rows: ["ll", "l."] },
		{ name: "lever", at: [20, 9], rows: ["ss", "ss"], moves: "bounce" },
		{ name: "eye", at: [6, 10], mirror: true, moves: "blink", rows: ["wwk", "wkk", "wkk"] },
		{ name: "mouth", at: [9, 15], rows: ["k.k.", ".k.k"] },
	],
};

/** A shop's session with something said in it. */
async function shop(at: Stage, answers: readonly string[] = [SAID]): Promise<Home & { readonly shown: WorkspaceId }> {
	const home = await homeWith(at, "Shop", answers);
	const shown = await home.session("Update the checkout copy");
	await home.open(shown);

	return { ...home, shown };
}

async function keep({ page }: Stage, pet: Drawn | undefined, place: WorkspaceId | null = null): Promise<void> {
	await (await page.server.client(page.as, context)).root(async (ctx) => {
		if (pet !== undefined) {
			await (await ctx.get(Mine, {})).keep({ id: uuidv7(), pet, place }, ctx);
		}
	}, context);
}

async function ask({ page }: Stage, workspace: WorkspaceId, question: string, choices: string[]): Promise<void> {
	await page.server.host.root(async (ctx) => {
		const by = { kind: "person", person: page.as.person } as const;
		const input = { question, choices };
		await raiseAsServer(await ctx.get(Things, {}), Question, { workspace, input, why: "", by, key: question }, ctx);
	}, context);
}

it("a question, on a desktop and a phone", async (t) => {
	const at = await stage(t, "pets", { viewport: VIEW });
	const { session } = await shop(at);
	await at.say(ASKED, "names the day");

	await ask(at, await session("Move sessions to Postgres"), "Which store should login sessions use?", [
		"Postgres",
		"Redis",
	]);

	await at.reads("Which store", "[data-pet-note]");
	await at.shot("ask");
	await at.size(PHONE);
	await at.reads("Which store", "[data-pet-note]");
	await at.shot("phone");
});

it("a pet that was told to climb", async (t) => {
	const at = await stage(t, "pets", { viewport: VIEW });
	const { session } = await shop(at);
	await session("Move sessions to Postgres");
	await session("Speed up the search");
	await at.say(ASKED, "names the day");
	await at.press("[data-pet=Pip] button");
	await at.browser.wait(`document.activeElement?.closest("[data-pet-note]")`);
	await at.browser.call("Input.insertText", { text: "climb the sessions list" });
	await at.browser.call("Input.dispatchKeyEvent", { type: "keyDown", key: "Enter", code: "Enter", text: "\r" });
	await at.browser.wait(`document.querySelector("[data-pet=Pip][data-ground^=ledge] [data-pet-note]")`);
	await at.shot("chat");
});

it("a pet with work to hand on", async (t) => {
	const at = await stage(t, "pets", { viewport: VIEW });
	const job = { do: "start", message: "The cart test fails now and then. Find out why and fix it." };
	const { session } = await shop(at, [JSON.stringify({ acts: [], job })]);
	await session("Move sessions to Postgres");
	await at.press("[data-pet=Pip] button");
	await at.browser.wait(`document.activeElement?.closest("[data-pet-note]")`);
	await at.browser.call("Input.insertText", { text: "get someone to fix the flaky cart test" });
	await at.browser.call("Input.dispatchKeyEvent", { type: "keyDown", key: "Enter", code: "Enter", text: "\r" });
	await at.browser.wait(`document.querySelector("[data-pet-card] button:not(:disabled)")`);
	await at.shot("start");
});

it("two pets with questions, one that is put away, and the settings of one", async (t) => {
	const at = await stage(t, "pets", { viewport: VIEW });
	const { home, session } = await shop(at);
	const setup = await homeWith(at, "My setup", [callAnswer("bash", { command: "sleep 60" })]);
	await keep(at, STARTERS[1]);
	await keep(at, STARTERS[2], setup.home);
	await keep(at, STARTERS[4], home);
	await at.say(ASKED, "names the day");
	await ask(at, await setup.session("Clean up shell aliases"), "Remove the 6 unused aliases?", ["Yes", "No"]);
	await at.reads("unused aliases", "[data-pet=Bolt] [data-pet-note]");
	await ask(at, await session("Fix the flaky cart test"), "Allow a force push to fix/cart?", ["Allow", "Deny"]);
	await at.reads("force push", "[data-pet=Brew] [data-pet-note]");
	await at.shot("several");
	await at.press("[data-pet=Moss] button");
	await at.choose("Pets");
	await at.reads("Looks after", "[data-pets-page]");
	await at.press('[aria-label="Put Moss away"]');
	await at.reads("Moss", "[data-pets-away]");
	await at.shot("pets", "[role=dialog]");
	await at.size({ ...VIEW, height: 2200 });
	await at.press('[aria-label="Settings of Brew"]');
	await at.type("[data-pet-settings] textarea", "Grumpy before noon. Few words, dry jokes.");
	await at.shot("settings", "[role=dialog]");
});

it("a pet an agent drew", async (t) => {
	const at = await stage(t, "pets", { viewport: VIEW });
	const show = `const shown = await tools.pedroklein__pets__hatchery__show(${JSON.stringify({ pet: TOASTER })}); image(shown.image);`;

	await shop(at, [
		callAnswer("codemode", { code: show }),
		"Crumb is on the card. The lever twitches when an agent works.",
	]);

	await at.press("[data-pet=Pip] button");
	await at.choose("Pets");
	await at.type("[data-pet-describe]", "a nervous toaster");
	await at.press("[data-pet-hatch]");
	await at.reads("Crumb is on the card");
	await at.shot("hatch");
});

it("pets that meet", async (t) => {
	const at = await stage(t, "pets", { viewport: VIEW });
	await at.browser.colorScheme("dark");
	const { shown } = await shop(at);
	await at.say(ASKED, "names the day");
	const { server, as } = at.page;
	const ben = await person(server, { name: "Ben" }, context);

	await (await server.client(as, context)).root(async (ctx) => {
		const share = withTicks(await ctx.get(Workspace, { workspace: shown }), "share");
		await share?.setRole({ party: { kind: "person", person: ben.person }, role: "viewer" }, ctx);
	}, context);

	await (await server.client(ben, context)).root(async (ctx) => {
		const [boo] = STARTERS.slice(3);

		if (boo !== undefined) {
			await (await ctx.get(Mine, {})).keep({ id: "boo", pet: boo, place: null }, ctx);
		}

		await ctx.get(SessionPresence, { session: sessionOf(shown) });
		await ctx.get(Meeting, { session: sessionOf(shown), pet: "boo" });
		await at.reads("Boo · Ben", "[data-visitor]");
		await at.browser.wait(`document.querySelector("[data-pet=Pip][data-ground=box] [data-mood=done]")`);
		await at.browser.wait(`document.querySelector("[data-visitor] [data-mood=done]")`);
		await at.shot("meet");
	}, context);
});
