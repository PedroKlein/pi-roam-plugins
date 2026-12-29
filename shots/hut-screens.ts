// A hut-booking app as an agent would draw it with the Phone look.
import { STARTERS } from "../plugins/mockups/src/starters.ts";

const icon = (name: string): string => `<i data-icon="${name}"></i>`;

const TOP = `<div class="phone-status"><span>9:41</span>${icon("signal")}${icon("wifi")}${icon("battery-full")}</div>`;

const bar = (title: string, action: string): string =>
	`<header class="phone-bar"><button class="btn icon" aria-label="Back">${icon("chevron-left")}</button><h2>${title}</h2><button class="btn icon" aria-label="More">${icon(action)}</button></header>`;

const phone = (head: string, body: string, foot: string): string =>
	`<div class="phone">${TOP}${head}<main class="phone-body">${body}</main><footer class="phone-foot">${foot}</footer></div>`;

const go = (text: string, to: string): string =>
	`<button class="btn main" data-name="Main button" data-to="${to}">${text}</button>`;

interface Hut {
	readonly name: string;
	readonly about: string;
	readonly price: string;
	readonly tone: number;
	readonly left: string;
	readonly state: "good" | "warn" | "bad";
}

const hut = ({ name, about, price, tone, left, state }: Hut, isOn = false): string =>
	`<label data-name="${name} row"><div class="photo" data-tone="${String(tone)}" style="width:60px;height:60px;min-height:0;border-radius:10px"></div><div class="grow"><div class="strong">${name}</div><small class="muted">${about}</small><br><small class="status ${state}">${left}</small></div><div style="text-align:right"><div class="strong num">${price}</div><input type="radio" name="hut" ${isOn ? "checked" : ""} style="margin-top:8px"></div></label>`;

const ALDER: Hut = {
	name: "Alder Hut",
	about: "1,860 m, 4 h 10 from here",
	price: "€38",
	tone: 3,
	left: "6 beds left",
	state: "good",
};

const RIDGE: Hut = {
	name: "Ridge House",
	about: "2,240 m, 5 h 35, dinner",
	price: "€45",
	tone: 6,
	left: "2 beds left",
	state: "warn",
};

const LAKE: Hut = {
	name: "Lake Cabin",
	about: "1,510 m, 2 h 50, no water",
	price: "€32",
	tone: 1,
	left: "9 beds left",
	state: "good",
};

const NORTH: Hut = {
	name: "North Col Bivouac",
	about: "2,710 m, 7 h 20",
	price: "€15",
	tone: 5,
	left: "Full on Friday",
	state: "bad",
};

const CHIPS = `<div class="chips" data-name="Filters"><button class="chip" aria-pressed="true">All 12</button><button class="chip">Dinner</button><button class="chip">Under 5 h</button><button class="chip">Dogs</button></div>`;

const DATES = `<section class="group" data-name="Dates"><a href="#"><span class="tile main">${icon("calendar-days")}</span><div class="grow"><div class="strong">Fri 12 to Sat 13 June</div><small class="muted">1 night, 2 people</small></div>${icon("chevron-right")}</a></section>`;

const dot = (x: number, y: number, price: string, isOn = false): string =>
	`<span class="strong num" style="position:absolute;left:${String(x)}px;top:${String(y)}px;padding:5px 11px;border-radius:99px;background:${isOn ? "var(--main)" : "var(--surface)"};color:${isOn ? "var(--on-main)" : "var(--ink)"};box-shadow:var(--shadow-2);font-size:14px">${price}</span>`;

const MAP = `<svg viewBox="0 0 390 420" width="100%" height="100%" preserveAspectRatio="xMidYMin slice" style="position:absolute;inset:0" fill="none"><rect width="390" height="420" fill="#e4ebe3"/><g stroke="#cbd8cc" stroke-width="1.5"><path d="M-10 90C60 40 120 60 170 100s130 40 230-40"/><path d="M-10 130C70 80 120 105 175 140s130 45 225-35"/><path d="M-10 172c90-45 135-20 190 10s125 42 220-30"/><path d="M-10 330c80-40 150-20 210 5s120 30 200-10"/><path d="M-10 366c80-36 150-18 210 5s120 30 200-10"/><path d="M60 250c40-30 90-20 110 5s-20 50-60 50-80-30-50-55z"/><path d="M80 258c25-18 60-12 72 3s-12 32-40 32-52-18-32-35z"/></g><path d="M250 236c34-22 86-14 100 12s-26 46-62 42-68-34-38-54z" fill="#bcd6e6"/><path d="M-10 392C60 352 92 306 132 268s60-58 110-66 66-62 84-98 40-50 74-64" stroke="#fff" stroke-width="8"/><path d="M-10 392C60 352 92 306 132 268s60-58 110-66 66-62 84-98" stroke="var(--main)" stroke-width="4"/></svg>`;

const mapFirst = (button: string): string =>
	`<div class="phone">${TOP}${bar("Aletsch traverse", "sliders-horizontal")}<div style="position:relative;flex:1" data-name="Map">${MAP}${dot(96, 246, "€32")}${dot(212, 178, "€38", true)}${dot(296, 74, "€45")}</div>
<section class="sheet" data-name="Chosen hut"><div class="row"><div class="photo" data-tone="3" style="width:76px;height:76px;border-radius:12px"></div><div class="grow"><h2>Alder Hut</h2><small class="muted">1,860 m, 4 h 10 from here</small><br><small class="status good">6 beds left</small></div></div>
<div class="row gap-6 num" style="margin:16px 0"><span class="row gap-1">${icon("utensils")}Dinner 18:30</span><span class="row gap-1">${icon("shower-head")}Warm</span><span class="row gap-1">${icon("dog")}Dogs</span></div>${go(button, "pay").replace("btn main", "btn main wide")}</section></div>`;

const DAYS = Array.from({ length: 31 }, (_, day) => {
	const isOn = day === 12 || day === 13;
	const isFull = [6, 7, 20, 21, 27].includes(day);
	const colour = isFull ? "color:var(--ink-3);text-decoration:line-through" : "";

	return day === 0
		? "<span></span>"
		: `<span style="display:grid;height:42px;place-items:center;border-radius:10px;${isOn ? "background:var(--main);color:var(--on-main);font-weight:600" : colour}">${String(day)}</span>`;
}).join("");

const CALENDAR = `<section class="panel" data-name="Calendar"><div class="panel-body"><div class="row"><h2 class="grow">June</h2>${icon("chevron-left")}${icon("chevron-right")}</div><div class="num" style="display:grid;grid-template-columns:repeat(7,1fr);gap:2px;margin-top:12px;text-align:center;font-size:16px">${["M", "T", "W", "T", "F", "S", "S"].map((day) => `<small class="muted">${day}</small>`).join("")}${DAYS}</div></div></section>`;

const SIZE = { width: 390, height: 844 };
const WAYS = { section: "Choose a hut, three ways", ...SIZE };
const THEN = { section: "Then", ...SIZE };

const PAY = STARTERS.phone.screens.find(({ title }) => title === "Pay")?.html ?? "";

export const HUT_SCREENS = [
	{
		...WAYS,
		screen: "list-first",
		title: "List first",
		option: "A",
		html: phone(
			bar("Where to sleep", "map"),
			`${DATES}${CHIPS}<section class="group" data-name="Huts">${hut(ALDER, true)}${hut(RIDGE)}${hut(LAKE)}${hut(NORTH)}</section>`,
			go("Book Alder Hut", "pay"),
		),
	},
	{ ...WAYS, screen: "map-first", title: "Map first", option: "B", html: mapFirst("Book Alder Hut") },
	{
		...WAYS,
		screen: "dates-first",
		title: "Dates first",
		option: "C",
		html: phone(
			bar("When do you go?", "users"),
			`${CALENDAR}<h3 class="group-title">3 huts have beds for 2</h3><section class="group" data-name="Huts">${hut(ALDER, true)}${hut(LAKE)}</section>`,
			go("Book Alder Hut", "pay"),
		),
	},
	{
		...THEN,
		screen: "pay",
		title: "Pay",
		html: PAY.replace("Ridge House", "Alder Hut")
			.replace("Sat 13 to Sun 14", "Fri 12 to Sat 13")
			.replace('data-name="Pay"', 'data-name="Pay" data-to="booked"'),
	},
	{
		...THEN,
		screen: "booked",
		title: "Booked",
		html: phone(
			"",
			`<div class="empty" style="padding-top:56px"><span class="tile main" style="width:68px;height:68px;border-radius:50%">${icon("check")}</span><h1 style="margin-top:12px">Your beds are booked</h1><p>We sent it to ines@example.com. The code for the door comes on Friday morning.</p></div><section class="group" data-name="Booking"><div><div class="photo" data-tone="3" style="width:60px;height:60px;border-radius:10px"></div><div class="grow"><div class="strong">Alder Hut</div><small class="muted">Fri 12 to Sat 13 June, 2 beds</small></div></div><a href="#"><span class="tile">${icon("calendar-plus")}</span><div class="grow strong">Add to calendar</div>${icon("chevron-right")}</a><a href="#"><span class="tile">${icon("route")}</span><div class="grow strong">Way there, 4 h 10</div>${icon("chevron-right")}</a><a href="#"><span class="tile">${icon("phone")}</span><div class="grow strong">Call the hut</div>${icon("chevron-right")}</a></section>`,
			go("Back to today", "map-first"),
		),
	},
] as const;

const bed = (name: string, about: string, isOn = false): string =>
	`<label data-name="${name}"><span class="tile">${icon("bed-single")}</span><div class="grow"><div class="strong">${name}</div><small class="muted">${about}</small></div><input type="checkbox" ${isOn ? "checked" : ""}></label>`;

/** What the agent draws once people asked for the price and the beds. */
export const NEXT_SCREENS = [
	{ screen: "map-first", html: mapFirst("Book Alder Hut, €38") },
	{
		...THEN,
		screen: "choose-beds",
		title: "Choose beds",
		html: phone(
			bar("Choose your beds", "circle-help"),
			`<section class="group" data-name="Stay"><div><span class="tile main">${icon("house")}</span><div class="grow"><div class="strong">Alder Hut</div><small class="muted">Fri 12 to Sat 13 June, 2 people</small></div></div></section><h3 class="group-title">Room 1, for 6</h3><section class="group">${bed("Lower bunk", "By the window", true)}${bed("Upper bunk", "By the window", true)}${bed("Lower bunk", "By the door")}</section><h3 class="group-title">Attic, for 10</h3><section class="group">${bed("Two mats together", "Under the roof, €28 each")}${bed("Single mat", "Beside the ladder, €28")}</section>`,
			go("Take 2 beds, €76", "pay"),
		),
	},
] as const;
