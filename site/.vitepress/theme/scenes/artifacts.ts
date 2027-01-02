import "./artifacts.css";
import { icon } from "../icons.ts";
import { button } from "../parts.ts";
import type { Scene, Stage } from "../player.ts";

/** An artifact over the whole window: its name and tabs, the work itself, and the chat or the comments beside it. */
export const large = (name: string, tabs: string, main: string, side = ""): string =>
	`<div class="back"></div><div class="large"><div class="work"><div class="top"><b>${name}</b>${tabs}<u>Make small</u></div>${main}</div>${side}</div>`;

export const topTab = (text: string, isOpen = false): string => `<span class="t${isOpen ? " on" : ""}">${text}</span>`;

const BUTTON = "Book Alder Hut";
const PRICED = "Book Alder Hut, €38";
const FULL = [7, 20, 21, 27];

const phone = (id: string, title: string, body: string, main: string): string =>
	`<div class="screen"><div class="phone ${id}"><h5>${title}</h5>${body}<div class="go" data-id="${id}-go">${main}</div></div></div>`;

const hut = (name: string, price: string): string =>
	`<div class="hut"><i></i><span>${name}</span><b>${price}</b></div>`;

const days = Array.from(
	{ length: 28 },
	(_, index) =>
		`<i class="${index === 11 || index === 12 ? "on" : ""}${FULL.includes(index + 1) ? "full" : ""}">${index + 1}</i>`,
).join("");

const screen = (id: string, label: string, drawn: string): string =>
	`<div class="cell cell-${id}"><div class="label" data-id="${id}-label">${label}</div>${drawn}</div>`;

const bed = (name: string, isTaken: boolean): string =>
	`<div class="hut"><i class="bed"></i><span>${name}</span><em class="tick${isTaken ? " on" : ""}">${isTaken ? icon("check") : ""}</em></div>`;

const way = (letter: string, name: string): string => `<span><b>${letter}</b> ${name}</span>`;

/** The screens of the demo mockup, a hut booking. `after` goes behind the label of each of the three ways, `more` behind Pay. */
export const huts = (after: (letter: string) => string, more = ""): string =>
	`<div class="canvas"><h4>Choose a hut, three ways</h4><div class="screens">${[
		screen(
			"a",
			way("A", "List first") + after("a"),
			phone(
				"a",
				"Where to sleep",
				hut("Alder Hut", "€38") + hut("Ridge House", "€45") + hut("Lake Cabin", "€32"),
				BUTTON,
			),
		),
		screen(
			"b",
			way("B", "Map first") + after("b"),
			phone(
				"b",
				"Aletsch traverse",
				`<div class="map"><svg viewBox="0 0 190 150" preserveAspectRatio="none" aria-hidden="true"><path class="hill" d="M-5 40c60-30 90 30 200-20M-5 70c70-30 90 30 200-15M-5 120c60-40 120 20 200-20"/><ellipse cx="140" cy="100" rx="24" ry="14"/><path class="way" d="M0 140C50 120 50 80 95 70S150 30 185 12"/></svg><em style="left:10%;top:62%">€32</em><em class="on" style="left:40%;top:38%">€38</em><em style="left:68%;top:10%">€45</em></div>${hut("Alder Hut", "€38")}`,
				BUTTON,
			),
		),
		screen(
			"c",
			way("C", "Dates first") + after("c"),
			phone("c", "When do you go?", `<div class="days">${days}</div>`, BUTTON),
		),
		screen(
			"pay",
			"<span>Pay</span>",
			phone(
				"pay",
				"Check and pay",
				'<div class="sum"><span>2 beds, 1 night</span><b>€76.00</b></div><div class="sum"><span>Dinner</span><b>€50.40</b></div><div class="sum total" data-id="total"><span>Total</span><b>€126.40</b></div>',
				"Pay €126.40",
			),
		),
	].join(
		"",
	)}${more}<p class="sticky"><b>Pi</b> I left search out. A route has 3 to 6 huts, so people can see them all.</p></div></div>`;

/** The screen that is drawn once somebody asked for it. */
export const beds = (label: string): string =>
	screen(
		"beds",
		`<span>Choose beds</span>${label}`,
		phone(
			"beds",
			"Choose your beds",
			bed("Lower bunk", true) + bed("Upper bunk", true) + bed("Single mat", false),
			"Take 2 beds, €76",
		),
	);

export const priced = PRICED;

/** A numbered drop on the corner of a part, in the colour of who wrote the comment. */
export const pin = (text: string, look = ""): string => `<span class="pin ${look}" data-pin="${text}">${text}</span>`;

/** The small box in which one writes about the part one pressed. */
export const writing = (about: string, buttons: string): string =>
	`<div class="writing"><small>${about}${icon("close")}</small><span class="txt"></span><div class="act"><span></span>${buttons}</div></div>`;

const ticked = `<i class="box on">${icon("check")}</i>`;
const answered = `<i class="box check">${icon("check")}</i>`;

const comment = (id: string, mark: string, about: string, who: string, words: string, reply = ""): string =>
	`<div class="row" data-id="${id}">${mark}<div><small>${about}</small><p><b>${who}</b> ${words}</p>${reply}</div></div>`;

const OURS = [
	["r1", "Main button, on B", "Say what it costs, too."],
	["r2", "Calendar, on C", "Grey out the nights that are full."],
	["r3", "Price, on Pay", "Show the price per person."],
] as const;

const [FIRST, SECOND, THIRD] = OURS;

const mine = ([id, about, words]: (typeof OURS)[number], mark: string): string =>
	comment(id, mark, about, "You", words);

const bens = comment("r4", '<i class="box"></i>', "Map, on B", "Ben", "The pins are too small for a thumb.");

const counts = (open: number, yours: number): string =>
	`<span class="on">Open ${open}</span><span>For you ${yours}</span><span>Resolved 0</span>`;

const send = (text: string): string => button(text, "main", "send");

const side = `<div class="side list"><div class="top"><span class="t">Chat</span><span class="t on">Comments <em>2</em></span>${icon("close")}</div><div class="filters">${counts(2, 0)}</div><div class="rows"><h6>Not sent yet</h6><div class="unsent">${mine(FIRST, ticked)}${mine(SECOND, ticked)}</div><div class="heard"></div></div><div class="sending"><span class="more">Anything to add? (optional)</span>${send("Send 2 comments to Pi")}</div></div>`;

const count = (stage: Stage, open: number, yours: number): void => {
	stage.fill(".side .t em", String(open));
	stage.fill(".filters", counts(open, yours));
};

export const scene: Scene = {
	start: `<div class="scene-artifacts many">${large(
		"Hut booking",
		`${topTab("First ideas", true)}<span class="faces"><i>A</i><i class="ben">B</i>2 here</span>`,
		huts(() => "", beds("")),
		side,
	)}</div>`,
	still: 1,
	beats: [
		{
			say: "Press whatever you would change and say so. The agent doesn’t start yet.",
			hold: 700,
			play: async (stage) => {
				stage.add(".phone.b", pin("1"));
				stage.add(".phone.c", pin("2"));
				await stage.wait(500);
				await stage.click("[data-id=total]");
				stage.mark("[data-id=total]", "ring");
				stage.add(".work", writing("Price, on Pay", button("Add", "main", "add")));
				await stage.type(".txt", THIRD[2]);
				await stage.click("[data-id=add]");
				stage.remove(".writing");
				stage.mark("[data-id=total]", "ring", false);
				stage.add(".phone.pay", pin("3"));
				stage.add(".unsent", mine(THIRD, ticked));
				stage.fill(".sending .b", "Send 3 comments to Pi");
				count(stage, 3, 0);
			},
		},
		{
			say: "Others in the project look at it with you, and add what they see.",
			hold: 1300,
			play: async (stage) => {
				stage.add(".phone.b .map", '<span class="other-hand">Ben</span>');
				await stage.wait(700);
				stage.add(".phone.b", pin("B", "ben"));
				stage.add(".unsent", bens);
				count(stage, 4, 0);
				await stage.wait(900);
				stage.add("[data-id=r3] div", '<p class="reply"><b>Ben</b> Only when there are two or more people.</p>');
			},
		},
		{
			say: "Send yours in one go, once you have seen it all.",
			hold: 1100,
			play: async (stage) => {
				await stage.click("[data-id=send]");
				for (const [id] of OURS) {
					stage.remove(`[data-id=${id}]`);
				}
				stage.add(
					".heard",
					`<h6>Sent to Pi</h6>${OURS.map((each) => mine(each, '<i class="box none"></i>')).join("")}`,
				);
				stage.fill(".sending .b", "Tick what Pi should get");
				stage.mark(".sending .b", "off");
				stage.remove(".other-hand");
			},
		},
		{
			say: "Every comment gets its answer, and a check shows you where to look.",
			hold: 2400,
			play: async (stage) => {
				const answers = [
					["1", "[data-id=b-go]", PRICED],
					["2", ".days", days],
					["3", "[data-id=total]", "<span>Total<br>€63.20 each</span><b>€126.40</b>"],
				] as const;
				for (const [name, part, drawn] of answers) {
					stage.fill(part, drawn);
					stage.fill(`[data-pin="${name}"]`, icon("check"));
					await stage.wait(450);
				}
				stage.mark(".days", "told");
				stage.fill(
					".heard",
					`<h6>Answered by Pi, for you to check</h6>${OURS.map((each) => mine(each, answered)).join("")}`,
				);
				count(stage, 4, 3);
			},
		},
	],
};
