import { it, type TestContext } from "node:test";
import { targetPath } from "@earendil-works/pi-roam/v1/testing";
import { PluginsView } from "../plugins/workbench/contract.ts";
import { benchIn, keep, ROAM } from "../plugins/workbench/test/made.ts";
import { type Shop, shop } from "../plugins/workbench/test/shop.ts";
import { homeWith, PHONE, type Stage, script, stage, WINDOW } from "./stage.ts";

const WIDE = { ...WINDOW, width: 1440, height: 920 };

const TRIED =
	"Each deploy now names the person it waits for, with an Approve button for them. I tried it in a test Pi.";

const TESTED = "Before you apply it, I tested the update on data saved by the version before.";
const ASKED = "I asked two models the same three things in the test Pi.";
const CHECKED = "Almost. Some things are still missing before it can go out.";

it("a plugin in a test Pi, on its page and on a phone", async (t) => {
	const at = await building(t, [script(call("try")), TRIED]);
	await at.say("Show who a deploy waits for, and let that person approve it.", TRIED);
	await see(at);
	await at.browser.wait(`document.querySelectorAll("[data-workbench] img").length === 4`);
	await at.shot("try");
	await at.shot("card", "[data-workbench-card]");
	await at.press('[data-workbench-section="page"]');
	await at.press("[data-workbench-page] header");
	await at.choose("Open it large");
	await at.press('[data-workbench-place="Below"]');
	await at.browser.wait(`document.querySelector("[data-workbench-marked]")`);

	// The line that Deploys draws below the message box.
	await at.browser.evaluate(`(() => {
		const line = document.querySelector("[data-workbench-marked]").getBoundingClientRect();
		const at = { bubbles: true, clientX: line.x + line.width / 2, clientY: line.y + line.height / 2 };
		document.querySelector("[data-workbench-screen]").dispatchEvent(new MouseEvent("click", at));
	})()`);

	await at.shot("page");
});

it("a plugin in a test Pi on a phone", async (t) => {
	const at = await building(t, [script(call("try")), TRIED]);
	await at.say("Show who a deploy waits for.", TRIED);
	await see(at);
	await at.size(PHONE);
	await at.browser.colorScheme("dark");
	await at.browser.wait(`document.querySelectorAll("[data-workbench] img").length === 4`);
	await at.shot("phone");
});

it("an update that would lose what people saved", async (t) => {
	const at = await building(t, [script(call("update")), TESTED]);
	await at.say("Can I apply it?", TESTED);
	await see(at);
	await at.shot("update");
});

it("whether agents find the tools", async (t) => {
	const asks = [
		{ ask: "What is live right now?", uses: ["read"] },
		{ ask: "Ship the checkout", uses: ["start"] },
		{ ask: "Who does it wait for?", uses: ["read"] },
	];

	const at = await building(t, [
		// Every model answers from the same script, so in the test Pi it has to try the plugin instead.
		script(`if ("example__deploys__board__read" in tools) return await tools.example__deploys__board__read({ board: "shop" });
${call("agents", { asks, models: ["faux-1", "faux-thinking"] })}`),
		ASKED,
	]);

	await at.say("Do other models understand these tools too?", ASKED);
	await see(at);
	await at.shot("agents");
});

it("what is missing before it goes out", async (t) => {
	const at = await building(t, [script(call("ship")), CHECKED], { careful: true });
	await at.say("Is it ready to go out?", CHECKED);
	await see(at);
	await at.browser.wait(`document.querySelectorAll("[data-workbench] img").length === 2`);
	await at.shot("ship");
});

it("which plugins a new Pi Roam breaks", async (t) => {
	const repo = shop();
	t.after(repo.remove);
	const at = await stage(t, "workbench", { viewport: WIDE });
	const { home, session } = await homeWith(at, "My plugins", [], repo.deploys);
	const made = await session("Pi Roam 1.13");
	const { server, as } = at.page;
	const bench = await benchIn(server, made, as.person, repo.deploys);
	await keep(server, bench, "roam", ROAM);

	await at.page.open(
		targetPath(
			[at.pi, home, made],
			{ kind: "thing", workspace: made, thing: bench },
			{ kind: "view", view: PluginsView },
		),
	);

	await at.reads("Need work");
	await at.shot("roam");
});

async function building(t: TestContext, answers: readonly string[], options = {}): Promise<Stage> {
	const repo: Shop = shop(options);
	t.after(repo.remove);
	const at = await stage(t, "workbench", { viewport: WIDE });
	const { session, open } = await homeWith(at, "My plugins", answers, repo.deploys);
	await open(await session("Deploys: show who waits"));

	return at;
}

async function see(at: Stage): Promise<void> {
	await at.press("[data-workbench-see]");
	await at.browser.wait(`document.querySelector("[data-workbench]")`);
}

function call(tool: string, args: object = {}): string {
	return `await tools.pedroklein__workbench__bench__${tool}(${JSON.stringify(args)});`;
}
