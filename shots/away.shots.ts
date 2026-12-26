import { it, type TestContext } from "node:test";
import { fakeMac } from "../plugins/away/test/fake-mac.ts";
import { homeWith, PHONE, type Stage, script, stage, WINDOW } from "./stage.ts";

/** A session whose agent works, on a stand-in for a Mac. */
async function working(t: TestContext, height: number): Promise<Stage> {
	const mac = await fakeMac();
	const at = await stage(t, "away", { viewport: { ...WINDOW, width: 1000, height } });
	t.after(async () => mac.close());

	// The model repeats its last answer, so the run never ends.
	const { session, open } = await homeWith(at, "Storefront", [script("return 1;")]);
	await open(await session("Move sessions to Postgres"));
	await at.browser.wait(`document.querySelector('[contenteditable="true"]')`);
	await at.browser.type('[contenteditable="true"]', "Move the login sessions to Postgres.");
	await at.browser.click('button[aria-label="Send"]');
	await at.browser.wait(`document.querySelector("[data-away]")?.ariaLabel.includes("staying awake")`);
	await at.press("[data-away]");
	await at.reads("1 agent working");

	return at;
}

it("the button's menu", async (t) => {
	const { shot } = await working(t, 560);
	await shot("menu");
});

it("the settings", async (t) => {
	const { shot, choose, reads } = await working(t, 720);
	await choose("Alert settings");
	await reads("Down to 20%");
	await shot("settings");
});

it("on a phone", async (t) => {
	const at = await working(t, 720);
	await at.size(PHONE);
	await at.browser.colorScheme("dark");
	await at.shot("phone");
});
