import { it } from "node:test";
import { BACKGROUND_CONTEXT as context, participant } from "@earendil-works/pi-roam/v1";
import { person } from "@earendil-works/pi-roam/v1/testing";
import { homeWith, PHONE, type Stage, script, stage, WINDOW } from "./stage.ts";

const STORE = {
	label: "Store",
	prompt: "Where should login sessions live?",
	type: "single",
	context: "Sign-in needs a place to keep who is logged in. Traffic is about 40 requests a second.",
	options: [
		{
			label: "Postgres",
			description: "One more table in the database you already run. Slower than Redis, but far from its limit here.",
			recommended: true,
		},
		{ label: "Redis", description: "Fastest, and one more service to run, back up and pay for." },
		{ label: "Signed cookies", description: "Nothing to store, but a session can't be ended from the server." },
	],
};

const CHECKS = {
	label: "Checks",
	prompt: "Which checks should run on every pull request?",
	type: "multi",
	options: [
		{ label: "Lint and types", description: "About 40 seconds.", recommended: true },
		{ label: "Browser tests", description: "Catches broken pages, adds about 6 minutes." },
	],
};

const NAME = { label: "Name", prompt: "What should the sign-in page be called?", type: "text" };

const ASKED = "I asked you three things about the sign-in. Meanwhile I'm writing its tests.";

// The model answers by how many answers a request holds, so Explain gets the first of these.
const EXPLANATION =
	"Redis keeps data in memory, which makes it very fast. It is also a second system to run and back up. At 40 " +
	"requests a second you would hardly notice the speed.";

async function asking(at: Stage, args: object, who?: string): Promise<void> {
	const { home, session, open } = await homeWith(at, "Storefront", [
		EXPLANATION,
		script(`return await tools.pedroklein__ask__tools__ask(${JSON.stringify(args)});`),
		ASKED,
		"Thanks. Sessions go to Postgres, and I add the smoke test to the deploy.",
	]);

	if (who !== undefined) {
		await person(at.page.server, { name: who, in: [home], role: participant }, context);
	}

	await open(await session("Sign-in page"));
	await at.say("What is Redis, in short?", "hardly notice the speed");
	await at.say("Add a sign-in page to the shop.", ASKED);
}

it("a form, its private explanation and the answers", async (t) => {
	const at = await stage(t, "ask", { viewport: { ...WINDOW, height: 940 } });
	const { shot, press, type, reads } = at;
	await asking(at, { questions: [STORE, CHECKS, NAME], meanwhile: "I write the tests" });
	await shot("form");
	await press('[data-ask-option="Postgres"] [role="radio"]');
	await type('[data-ask-option-note="Postgres"]', "Same database as users");
	await press('[data-ask-explain="Redis"]');
	await reads("hardly notice the speed", "[data-ask-explanation]");
	await shot("explain");
	await press("[data-ask-explain-close]");
	await press("[data-ask-next]");
	await press('[data-ask-option="Lint and types"] [role="checkbox"]');
	await press('[data-ask-option="Browser tests"] [role="checkbox"]');
	await type("[data-ask-custom]", "A smoke test after deploy");
	await shot("several");
	await press("[data-ask-next]");
	await press("[data-ask-send]");
	await reads("Sessions go to Postgres");
	await shot("answered");
});

it("a vote", async (t) => {
	const at = await stage(t, "ask");
	const { shot, press, reads } = at;
	await asking(at, { questions: [STORE], decide: "everyone" }, "Ben");
	await press('[data-ask-option="Postgres"] [role="radio"]');
	await press("[data-ask-send]");
	await reads("1 of 2 answered");
	await shot("vote");
});

it("on a phone", async (t) => {
	const at = await stage(t, "ask");
	const { browser, shot, press, size } = at;
	await asking(at, { questions: [STORE, CHECKS] });
	await size(PHONE);
	await browser.colorScheme("dark");
	await press('[data-ask-option="Redis"] [role="radio"]');
	await shot("phone");
});
