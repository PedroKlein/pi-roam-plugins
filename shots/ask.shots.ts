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

const SCREEN = {
	label: "First screen",
	prompt: "What should the team app open on?",
	type: "single",
	options: [
		{
			label: "Sessions list",
			description: "What everyone is working on, newest first. You see at once what waits for you.",
			recommended: true,
			picture: {
				wireframe: {
					rows: ["bar bar bar bar", "side wait wait wait", "side list list list", "side list list list"],
					parts: {
						bar: "Team app",
						side: "Projects\nStorefront\nBilling\nDocs",
						wait: "Waiting for you\nAna asks about the sign-in page\nReview: checkout tests",
						list: "Everyone\nSign-in page, Ana, now\nInvoice export, Ben, 5 min\nSearch, Vic, 1 hour",
					},
				},
			},
		},
		{
			label: "Project cards",
			description: "A card for each project with who is in it. Gets long past twelve projects.",
			picture: {
				wireframe: {
					rows: ["bar bar bar bar", "a a b b", "c c new new"],
					parts: {
						bar: "Team app",
						a: "Storefront\nAna, Vic\n3 sessions",
						b: "Billing\nBen\n1 session",
						c: "Docs\nNobody now",
						new: "[New project]",
					},
				},
			},
		},
		{
			label: "Search first",
			description: "One field, with recent things under it. Fast when you know the name.",
			picture: {
				wireframe: {
					rows: ["bar bar bar bar", ". field field .", "recent recent recent recent"],
					parts: {
						bar: "Team app",
						field: "Search sessions, projects, people",
						recent: "Recent\nSign-in page\nBilling\nBen",
					},
				},
			},
		},
	],
};

const moved = (path: string) => ({ path, change: "moved" });
const added = (path: string, note?: string) => ({ path, change: "new", ...(note === undefined ? {} : { note }) });

const FOLDERS = {
	label: "Folders",
	prompt: "How should the shop's code be organised?",
	type: "single",
	options: [
		{
			label: "By feature",
			description: "Each thing a customer does has a folder, so a change stays in one place. Five files move.",
			recommended: true,
			picture: {
				files: [
					added("shop/checkout/", "Everything about paying"),
					moved("shop/checkout/page.tsx"),
					moved("shop/checkout/prices.ts"),
					moved("shop/checkout/prices.test.ts"),
					added("shop/sign-in/", "Everything about accounts"),
					added("shop/sign-in/page.tsx"),
					added("shop/sign-in/sessions.ts", "Who is logged in"),
					added("shop/shared/", "Used by both"),
					moved("shop/shared/button.tsx"),
					moved("shop/shared/database.ts"),
					{ path: "shop/server.ts" },
					{ path: "shop/package.json" },
				],
			},
		},
		{
			label: "By layer",
			description:
				"Pages, logic and storage apart. Clear rules on what may import what, but a change touches three folders.",
			picture: {
				files: [
					added("shop/pages/", "What people see"),
					moved("shop/pages/checkout.tsx"),
					added("shop/pages/sign-in.tsx"),
					moved("shop/pages/button.tsx"),
					added("shop/logic/", "Rules, no screens"),
					moved("shop/logic/prices.ts"),
					moved("shop/logic/prices.test.ts"),
					added("shop/storage/", "The database"),
					moved("shop/storage/database.ts"),
					added("shop/storage/sessions.ts"),
					{ path: "shop/server.ts" },
					{ path: "shop/package.json" },
				],
			},
		},
	],
};

const FLOW = {
	label: "Sessions",
	prompt: "Where does the shop keep who is logged in?",
	type: "single",
	options: [
		{
			label: "In the database",
			description: "No new service. Each request reads one more row.",
			recommended: true,
			picture: {
				diagram:
					"flowchart LR\n  B[Browser] -->|cookie| S[Shop]\n  S -->|reads session| P[(Postgres)]\n  S -->|orders| P",
			},
		},
		{
			label: "In Redis",
			description: "Faster, and one more service to run and back up.",
			picture: {
				diagram:
					"flowchart LR\n  B[Browser] -->|cookie| S[Shop]\n  S -->|reads session| R[(Redis)]\n  S -->|orders| P[(Postgres)]",
			},
		},
	],
};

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
	const at = await stage(t, "ask", { viewport: { ...WINDOW, width: 1440, height: 940 } });
	const { shot, press, type, reads } = at;
	await asking(at, { questions: [STORE, CHECKS, NAME], meanwhile: "I write the tests" });
	await shot("form");
	await press('[data-ask-option="Postgres"] [role="radio"]');
	await type('[data-ask-option-note="Postgres"]', "Same database as users");
	await press('[data-ask-explain="Redis"]');
	await reads("hardly notice the speed", "[data-ask-explanation]");
	await shot("explain");
	await press('button[aria-label="Close Details"]');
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

it("the pictures of options beside the chat", async (t) => {
	const at = await stage(t, "ask", { viewport: { ...WINDOW, width: 1440, height: 900 } });
	const { browser, shot, press, reads } = at;
	await asking(at, { questions: [FOLDERS, SCREEN, FLOW] });
	await press('[data-ask-details="By feature"]');
	await reads("Everything about paying");
	await press('[data-ask-pick="By feature"]');
	await shot("files");
	await press("[data-ask-next]");
	await reads("Ana asks about the sign-in page", "[data-ask-pictures]");
	await shot("wireframe");
	await press('[data-ask-option="Sessions list"] [role="radio"]');
	await press("[data-ask-next]");
	await press('[data-ask-show="all"]');
	await browser.wait(`document.querySelectorAll("[data-ask-picture] svg").length === 2`);
	await shot("compare");
});

it("the pictures on a phone", async (t) => {
	const at = await stage(t, "ask");
	const { shot, press, size } = at;
	await asking(at, { questions: [FOLDERS, SCREEN] });
	await size(PHONE);
	await press('[data-ask-details="By feature"]');
	await shot("files-phone");
});
