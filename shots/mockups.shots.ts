import { it } from "node:test";
import { BACKGROUND_CONTEXT as context, participant, SIGN_IN_STORAGE, viewer } from "@earendil-works/pi-roam/v1";
import { SignIns } from "@earendil-works/pi-roam/v1/server/sign-in";
import { Browser, person } from "@earendil-works/pi-roam/v1/testing";
import { HUTS, NEXT } from "../plugins/mockups/test/huts.ts";
import { type Home, homeWith, type Stage, script, stage } from "./stage.ts";

const VIEW = { width: 1440, height: 900, phone: false };
const LARGE = "[data-large]";
const DRAWN = "[data-canvas] iframe[data-drawn=true]";

const call = (verb: string, args: object): string =>
	`await tools.pedroklein__mockups__mockup__${verb}(${JSON.stringify(args)});`;

const NOTE = "I left search out. A route has 3 to 6 huts, so people can see them all.";
const TAKE_B = "I drew three first screens, and the two that follow. I’d take B: people pick huts along a route.";
const CHANGED = "The button on B now says the price, and there is a new screen, Choose beds.";

const HUT_BOOKING = [
	script(call("make", { title: "Hut booking" })),
	...HUTS.map((hut) => script(call("screen", { ...hut, page: "First ideas" }))),
	script(call("screen", { ...HUTS[0], screen: "winter", option: undefined, page: "Winter version" })),
	script(call("note", { screen: "map-first", text: NOTE })),
	TAKE_B,
];

const large = async ({ browser, choose }: Stage, screens: number): Promise<void> => {
	await choose("Open large");
	await browser.wait(`document.querySelectorAll("${LARGE} ${DRAWN}").length === ${String(screens)}`);
};

/** Points at a screen, or presses it, at a share of its width and height. */
async function point(browser: Browser, screen: string, [across, down]: readonly [number, number], isPress = false) {
	const { x, y } = await browser.evaluate<{ readonly x: number; readonly y: number }>(`(() => {
		const { x, y, width, height } = document.querySelector('${LARGE} [data-screen="${screen}"]').getBoundingClientRect();
		return { x: x + width * ${String(across)}, y: y + height * ${String(down)} };
	})()`);

	for (const type of isPress ? ["mousePressed", "mouseReleased"] : ["mouseMoved"]) {
		await browser.call("Input.dispatchMouseEvent", { type, x, y, button: isPress ? "left" : "none", clickCount: 1 });
	}
}

/** Someone else, with the mockup open large in a browser of their own. */
async function enter(at: Stage, { home }: Home, name: string, role: "participant" | "viewer"): Promise<Browser> {
	const { server, origin } = at.page;
	const who = await person(server, { name, in: [home], role }, context);

	const { token } = await server.host.root(
		async (ctx) =>
			(await ctx.get(SignIns, {})).issue(
				{ person: who.person, name, provider: "test", subject: who.person, label: "shots", kind: "browser" },
				ctx,
			),
		context,
	);

	const path = await at.browser.evaluate<string>("location.pathname");
	const browser = await Browser.start();
	await browser.open(`${origin}/_pi-roam/signed-in`);
	await browser.size(VIEW);
	await browser.evaluate(`localStorage.setItem(${JSON.stringify(SIGN_IN_STORAGE)}, ${JSON.stringify(token)})`);
	await browser.open(`${origin}${path}`);

	return browser;
}

const button = (label: string): string =>
	`[...document.querySelectorAll("button")].find((e) => e.checkVisibility() && e.innerText.trim() === ${JSON.stringify(label)})`;

it("a mockup beside the chat, large, with a comment, and changed", async (t) => {
	const at = await stage(t, "mockups", { viewport: VIEW });
	const { browser, choose, press, type, shot, say, reads } = at;

	const { session, open } = await homeWith(at, "Trailhead", [
		...HUT_BOOKING,
		...NEXT.map((next) => script(call("screen", next))),
		CHANGED,
	]);

	await open(await session("Choose a hut"));
	await say("Show me three ways to choose a hut, then payment.", TAKE_B);
	await browser.wait(`document.querySelectorAll("${LARGE} ${DRAWN}").length === 5`);
	await choose("Make small");
	await browser.wait(`document.querySelectorAll("[data-mockup] ${DRAWN}").length === 5`);
	await shot("tab");
	await large(at, 5);
	await choose("Pick B");
	await point(browser, "map-first", [0.5, 0.9], true);
	await type("[data-aside] textarea", "Say what it costs, too.");
	await shot("comment");
	await press(`[data-aside] button:last-child`);
	await type(`${LARGE} [contenteditable="true"]`, "and let people choose their beds");
	await press(`${LARGE} button[aria-label="Send"]`);
	await reads(CHANGED, "[data-chat]");
	await browser.wait(`document.querySelectorAll("${LARGE} ${DRAWN}").length === 6`);
	await shot("large");

	await browser.evaluate(
		`[...document.querySelectorAll("${LARGE} button")].find((e) => e.innerText === "Play").click()`,
	);

	await browser.wait(`document.querySelector("[data-player] iframe[data-drawn=true]")`);
	await shot("play");
});

it("three people on one mockup", async (t) => {
	const at = await stage(t, "mockups", { viewport: VIEW });
	const { browser, choose, press, shot, say } = at;
	const home = await homeWith(at, "Trailhead", HUT_BOOKING);
	await home.open(await home.session("Choose a hut"));
	await say("Show me three ways to choose a hut, then payment.", TAKE_B);
	const [ben, lea] = await Promise.all([enter(at, home, "Ben", participant), enter(at, home, "Lea", viewer)]);
	t.after(async () => Promise.all([ben.close(), lea.close()]));

	await Promise.all([
		browser.wait(`document.querySelectorAll("${LARGE} ${DRAWN}").length === 5`),
		...[ben, lea].map(async (each) => {
			await each.wait(button("Open"));
			await each.evaluate(`${button("Open")}.click()`);

			await each.wait(`document.querySelectorAll("${LARGE} ${DRAWN}").length === 5`);
		}),
	]);

	await choose("Pick B");
	await ben.evaluate(`document.querySelector('${LARGE} button[aria-label="Pick B"]').click()`);
	await point(ben, "map-first", [0.5, 0.9], true);
	await ben.type("[data-aside] textarea", "Say what it costs, too.");
	await ben.click("[data-aside] button:last-child");
	await press(`${LARGE} [data-comment]`);
	await point(ben, "dates-first", [0.5, 0.25]);
	await point(lea, "pay", [0.6, 0.45]);
	await browser.wait(`document.querySelector("${LARGE}").innerText.includes("Lea")`);
	await shot("people");
});

it("a plugin's part on Pi Roam's own page", async (t) => {
	const at = await stage(t, "mockups", { viewport: VIEW });
	const { shot, say } = at;
	const said = "Here it is, in the tab where it will live. The page around it is Pi Roam’s own, and so are the parts.";

	const { session, open } = await homeWith(at, "Pi plugins", [
		script(
			call("make", { title: "Routines" }),
			call("screen", {
				screen: "notice",
				title: "Routines, with a notice on top",
				look: "roam",
				html: ROUTINES,
			}),
		),
		said,
	]);

	await open(await session("Routines plugin"));
	await say("Mock up a notice for routines that can’t run.", said);
	await at.browser.wait(`document.querySelector("${LARGE} ${DRAWN}")`);
	await shot("roam");
});

const row = (name: string, when: string, isOn: boolean): string =>
	`<div class="row"><div>${name}<small>${when}</small></div><ui-switch.root ${isOn ? "default-checked" : ""}><ui-switch.thumb></ui-switch.thumb></ui-switch.root></div>`;

const ROUTINES = `<style>
.list { display: flex; flex-direction: column; gap: var(--semantic-dimension-space-gap-large) }
.row { display: flex; align-items: center; justify-content: space-between; padding: 10px 0; border-top: 1px solid var(--semantic-color-border-edge) }
.acts { display: flex; gap: var(--semantic-dimension-space-gap-small) }
.row small { display: block; color: var(--semantic-color-text-secondary) }
</style>
<div class="list">
<ui-notice.root><ui-notice.content>Two routines wait: their computer is off.</ui-notice.content></ui-notice.root>
<ui-field.root><ui-field.label>Find a routine</ui-field.label><ui-input placeholder="Name or repo"></ui-input></ui-field.root>
<div>${row("Morning summary", "Every day at 8:00", true)}${row("Tidy branches", "Fridays at 17:00", true)}${row("Check updates", "Paused", false)}</div>
<div class="acts"><ui-button hierarchy="primary" icon-start="Add">New routine</ui-button> <ui-button hierarchy="secondary">Import</ui-button></div>
</div>`;
