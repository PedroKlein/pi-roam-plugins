import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { it } from "node:test";
import { BACKGROUND_CONTEXT as context, participant, SIGN_IN_STORAGE, viewer } from "@earendil-works/pi-roam/v1";
import { SignIns } from "@earendil-works/pi-roam/v1/server/sign-in";
import { Browser, person } from "@earendil-works/pi-roam/v1/testing";
import type { Style } from "../plugins/mockups/contract.ts";
import { documentOf, dressFor } from "../plugins/mockups/src/dress.ts";
import { FONTS, ICON_ALIASES, ICONS } from "../plugins/mockups/src/kit-files.generated.ts";
import { STARTERS } from "../plugins/mockups/src/starters.ts";
import { HUT_SCREENS, NEXT_SCREENS } from "./hut-screens.ts";
import { type Home, homeWith, type Stage, script, stage } from "./stage.ts";

const KIT = { icons: ICONS, aliases: ICON_ALIASES, fonts: FONTS };
const VIEW = { width: 1440, height: 900, phone: false };
const LARGE = "[data-large]";
const DRAWN = "[data-canvas] iframe[data-drawn=true]";

const call = (verb: string, args: object): string =>
	`await tools.pedroklein__mockups__mockup__${verb}(${JSON.stringify(args)});`;

const NOTE = "I left search out. A route has 3 to 6 huts, so people can see them all.";
const TAKE_B = "I drew three first screens, and the two that follow. I’d take B: people pick huts along a route.";
const CHANGED = "The button on B now says the price, and there is a new screen, Choose beds.";

const PINE = [{ name: "main", value: "#0b6b50" }];

const HUT_BOOKING = [
	script(call("make", { title: "Hut booking", style: "phone", values: PINE }), call("look", {})),
	...HUT_SCREENS.map((hut) => script(call("screen", { ...hut, page: "First ideas" }))),
	script(call("screen", { ...HUT_SCREENS[0], screen: "winter", option: undefined, page: "Winter version" })),
	script(call("note", { screen: "map-first", text: NOTE })),
	TAKE_B,
];

const FOLLOWS = "Both follow the Work look, in your green. Try another main colour in the Design system tab.";
const CHECKED = "It’s built, and I checked it against the mockup. Two things are left. Shall I fix the button too?";

/** The payment as built, with two things that differ from its mockup. */
function builtPage(html: string): string {
	const style: Style = {
		from: { kind: "starter", starter: "phone" },
		name: "phone",
		look: STARTERS.phone,
		tuned: PINE,
	};

	const page = html
		.replaceAll(/ data-name="[^"]*"/gu, "")
		.replace('class="btn main"', 'class="btn main" style="height:42px"')
		.replace("<span>€126.40</span>", '<span style="color:var(--ink-2);font-weight:400">€126.40</span>');

	return documentOf(page, dressFor(style, page, "light", KIT), "()=>{}");
}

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
		...NEXT_SCREENS.map((next) => script(call("screen", next))),
		CHANGED,
	]);

	await open(await session("Choose a hut"));
	await say("Show me three ways to choose a hut, then payment.", TAKE_B);
	await browser.wait(`document.querySelectorAll("${LARGE} ${DRAWN}").length === 5`);
	await choose("Make small");
	await browser.wait(`document.querySelectorAll("[data-artifact] ${DRAWN}").length === 5`);
	await shot("tab");
	await large(at, 5);
	await choose("Pick B");
	await point(browser, "map-first", [0.5, 0.9], true);
	await type("[data-aside] textarea", "Say what it costs, too.");
	await shot("comment");
	await choose("Add");
	await choose("Add to this message");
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
	await ben.evaluate(`${button("Add")}.click()`);
	await press(`${LARGE} [data-comment]`);
	await point(ben, "dates-first", [0.5, 0.25]);
	await point(lea, "pay", [0.6, 0.45]);
	await browser.wait(`document.querySelector("${LARGE}").innerText.includes("Lea")`);
	await shot("people");
});

it("all comments, sent together, and a reply that asks someone", async (t) => {
	const at = await stage(t, "mockups", { viewport: VIEW });
	const { browser, choose, press, shot, say, type } = at;
	const answered = "Done. Pi’s answers are in the comments.";

	const home = await homeWith(at, "Trailhead", [
		...HUT_BOOKING,
		script(
			"const [, comment] = /Comment (\\S+) on/.exec(await tools.pedroklein__mockups__mockup__read({}));",
			"await tools.pedroklein__mockups__mockup__reply({ comment, text: 'Done: Friday morning, by email.' });",
		),
		answered,
	]);

	await home.open(await home.session("Choose a hut"));
	await say("Show me three ways to choose a hut, then payment.", TAKE_B);
	const ben = await enter(at, home, "Ben", participant);
	t.after(async () => ben.close());
	await ben.wait(button("Open"));
	await ben.evaluate(`${button("Open")}.click()`);

	await Promise.all(
		[browser, ben].map(async (each) => each.wait(`document.querySelectorAll("${LARGE} ${DRAWN}").length === 5`)),
	);

	const comment = async (by: Browser, screen: string, on: readonly [number, number], text: string) => {
		await point(by, screen, on, true);
		await by.type("[data-aside] textarea", text);
		await by.evaluate(`${button("Add")}.click()`);
		await by.wait(`document.querySelector("[data-aside] [data-said]")`);
		await by.click('[data-aside] button[aria-label="Close"]');
	};

	await comment(browser, "booked", [0.5, 0.55], "Say when the door code comes.");
	await press('[role="tab"][aria-selected="false"]');
	await press("[data-send-comments]");
	await browser.wait(`document.querySelector("[data-comments]").innerText.includes("Friday morning")`);
	await comment(browser, "map-first", [0.5, 0.92], "Say what it costs, too.");
	await comment(browser, "dates-first", [0.5, 0.25], "Grey out the nights that are full.");
	await comment(browser, "pay", [0.5, 0.45], "Show the price per person under the total.");
	await comment(ben, "map-first", [0.5, 0.35], "The pins are too small for a thumb.");
	await point(ben, "pay", [1.01, 0.25], true);
	await ben.wait(button("Reply"));
	await ben.evaluate(`${button("Reply")}.click()`);
	await ben.type("[data-aside] textarea", "Only when there are two or more people.");
	await ben.evaluate(`${button("Reply")}.click()`);
	await browser.wait(`document.querySelector("[data-comments]").innerText.includes("two or more people")`);
	await shot("comments");

	await browser.evaluate(
		`[...document.querySelectorAll("[data-row]")].find((e) => e.innerText.includes("per person")).click()`,
	);

	await choose("Reply");
	await type("[data-aside] textarea", "@");
	await shot("thread");
});

it("a design system, and what was built beside its mockup", async (t) => {
	const at = await stage(t, "mockups", { viewport: VIEW });
	const { browser, choose, shot, say } = at;
	const [overview, , invoice] = STARTERS.work.screens;
	const pay = STARTERS.phone.screens[1];

	if (overview === undefined || invoice === undefined || pay === undefined) {
		throw new Error("The looks have no such screens.");
	}

	const built = createServer((_request, response) => {
		response.setHeader("Content-Type", "text/html; charset=utf-8").end(builtPage(pay.html));
	});

	await new Promise<void>((done) => {
		built.listen(0, "127.0.0.1", done);
	});

	t.after(() => built.close());
	const url = `http://127.0.0.1:${String((built.address() as AddressInfo).port)}/`;

	const { session, open } = await homeWith(at, "Tally", [
		script(call("make", { title: "Tally", style: "work", values: PINE }), call("look", {})),
		script(call("screen", { screen: "overview", ...overview })),
		script(call("screen", { screen: "invoice", ...invoice })),
		FOLLOWS,
		script(call("make", { title: "Trailhead", style: "phone", values: PINE }), call("look", {})),
		script(call("screen", { screen: "pay", ...pay })),
		script(call("check", { screen: "pay", url })),
		CHECKED,
	]);

	await open(await session("First screens"));
	await say("Draw the overview and an invoice.", FOLLOWS);
	await browser.wait(`document.querySelectorAll("${LARGE} ${DRAWN}").length === 2`);
	await shot("work");
	await choose("Design system");
	await browser.wait(`document.querySelectorAll("[data-system] iframe[data-drawn=true]").length > 8`);
	await shot("system");
	await browser.click(`${LARGE} button[aria-label="Close"]`);
	await say("B it is. Build the payment, and check it.", CHECKED);
	await choose("Built");
	await browser.wait(`document.querySelector("[data-built] img")?.complete`);
	await browser.wait(`document.querySelector("[data-built] iframe[data-drawn=true]")`);
	await shot("built");
});

/** What the wall's 40 tiles have in common: a scripted answer holds 10,000 characters at most. */
const AGAIN = [
	'</b><span class="spacer"></span><span></span></span><span class="num v">',
	'<small> MW</small></span><span class="progress"><span style="display:block;width:',
	'%"></span></span></button><button data-name="',
	'" class="t "><span class="row"><b>',
];

const shorter = (html: string): string =>
	AGAIN.reduce((text, part, at) => text.replaceAll(part, `{{${String(at)}}}`), html);

it("a control room's wall", async (t) => {
	const at = await stage(t, "mockups", { viewport: VIEW });
	const wall = STARTERS.console.screens[2];

	if (wall === undefined) {
		throw new Error("The look has no such screen.");
	}

	const said = "The wall shows all 40 at once, and the turbine that stopped is open on the right.";

	const { session, open } = await homeWith(at, "Kattegat North", [
		script(
			call("make", { title: "Control room", style: "console" }),
			call("look", {}),
			`const again = ${JSON.stringify(AGAIN)};`,
			`const { html, ...wall } = ${JSON.stringify({ ...wall, html: shorter(wall.html) })};`,
			'const whole = again.reduce((text, part, at) => text.replaceAll("{{" + at + "}}", part), html);',
			'await tools.pedroklein__mockups__mockup__screen({ ...wall, html: whole, screen: "wall", title: "Night shift" });',
		),
		said,
	]);

	await open(await session("Control room"));
	await at.say("Mock up the wall our night shift watches 40 wind turbines on.", said);
	await at.browser.wait(`document.querySelector("${LARGE} ${DRAWN}")`);
	await at.shot("wall");
});

it("a plugin's part on Pi Roam's own page", async (t) => {
	const at = await stage(t, "mockups", { viewport: VIEW });
	const { shot, say } = at;
	const said = "Here it is, in the tab where it will live. The page around it is Pi Roam’s own, and so are the parts.";

	const { session, open } = await homeWith(at, "Pi plugins", [
		script(
			call("make", { title: "Routines" }),
			call("parts", {}),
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
.row { display: flex; align-items: center; justify-content: space-between; padding: 10px 0; border-top: 1px solid var(--semantic-color-border-secondary) }
.acts { display: flex; gap: var(--semantic-dimension-space-gap-small) }
.row small { display: block; color: var(--semantic-color-text-secondary) }
</style>
<div class="list">
<ui-notice.root><ui-notice.content>Two routines wait: their computer is off.</ui-notice.content></ui-notice.root>
<ui-field.root><ui-field.label>Find a routine</ui-field.label><ui-input placeholder="Name or repo"></ui-input></ui-field.root>
<div>${row("Morning summary", "Every day at 8:00", true)}${row("Tidy branches", "Fridays at 17:00", true)}${row("Check updates", "Paused", false)}</div>
<div class="acts"><ui-button hierarchy="primary" icon-start="Add">New routine</ui-button> <ui-button hierarchy="secondary">Import</ui-button></div>
</div>`;
