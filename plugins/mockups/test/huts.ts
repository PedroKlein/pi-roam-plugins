// The screens of a hut-booking app, as an agent would draw them.
const LOOK = `<style>
:root { --main: #0b6b50; --ink: #14211c; --moss: #52605a; --mist: #f1f6f4; --line: #d3deda; --corner: 16px }
body { display: flex; flex-direction: column; gap: 15px; padding: 24px 22px; background: var(--mist); color: var(--ink); font: 20px/1.35 Figtree, system-ui, sans-serif }
h1, p { margin: 0 }
h1 { font-size: 29px; line-height: 1.15 }
p, small { color: var(--moss); font-size: 20px }
small { display: block; font-size: 19px }
.row { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 14px 16px; border: 2px solid var(--line); border-radius: var(--corner); background: #fff; font-size: 22px; font-weight: 600 }
.row small { font-weight: 400 }
.row b { font-size: 21px }
.on { border-color: var(--main) }
.main { block-size: 62px; margin-block-start: auto; border: 0; border-radius: var(--corner); background: var(--main); color: #fff; font: 600 23px Figtree, system-ui, sans-serif }
.days { display: grid; grid-template-columns: repeat(7, 1fr); gap: 2px; padding: 9px; border: 2px solid var(--line); border-radius: var(--corner); background: #fff; font-size: 18px; line-height: 35px; text-align: center }
.days b { border-radius: 10px; background: var(--main); color: #fff }
.map { position: relative; block-size: 217px; border-radius: var(--corner); overflow: hidden; background: #dbe7e1 }
label { font-size: 20px; font-weight: 600 }
input { box-sizing: border-box; inline-size: 100%; block-size: 59px; margin-block-start: 15px; border: 2px solid #7d8c85; border-radius: var(--corner); background: #fff }
.tick { display: grid; inline-size: 74px; block-size: 74px; place-items: center; border-radius: 50%; background: var(--main) }
</style>`;

const hut = (name: string, about: string, price: string, isOn = false): string =>
	`<div class="row${isOn ? " on" : ""}" data-name="${name} row"><div>${name}<small>${about}</small></div><b>${price}</b></div>`;

const main = (text: string, to: string): string =>
	`<button class="main" data-name="Main button" data-to="${to}">${text}</button>`;

const MAP = `<div class="map" data-name="Map"><svg viewBox="0 0 170 120" width="100%" height="100%" preserveAspectRatio="xMidYMid slice"><path d="M-5 95C30 70 45 100 80 72S130 60 180 25" fill="none" stroke="#fff" stroke-width="5"/><path d="M20 50l18-26 18 26zM95 45l22-32 22 32z" fill="#b5cbc1"/><circle cx="48" cy="82" r="6" fill="#14211c"/><circle cx="138" cy="50" r="6" fill="#14211c"/><circle cx="88" cy="66" r="8" fill="#0b6b50" stroke="#fff" stroke-width="3"/></svg></div>`;

const days = Array.from({ length: 28 }, (_, at) =>
	at === 11 || at === 12 ? `<b>${String(at + 1)}</b>` : `<i>${String(at + 1)}</i>`,
);

const mapFirst = (button: string): string =>
	`${LOOK}<h1>Huts on your route</h1>${MAP}${hut("Alder Hut", "6 beds left", "€38", true)}${main(button, "pay")}`;

const PHONE = { width: 390, height: 544 };
const WAYS = { section: "Choose a hut, three ways", ...PHONE };
const THEN = { section: "Then", ...PHONE };

export const HUTS = [
	{
		...WAYS,
		screen: "list-first",
		title: "List first",
		option: "A",
		html: `${LOOK}<h1>Where to sleep</h1><p>Fri 12 to Sat 13 June, 2 people</p>${hut("Alder Hut", "6 beds left", "€38", true)}${hut("Ridge House", "2 beds left", "€45")}${hut("Lake Cabin", "9 beds left", "€32")}${main("Book Alder Hut", "pay")}`,
	},
	{ ...WAYS, screen: "map-first", title: "Map first", option: "B", html: mapFirst("Book Alder Hut") },
	{
		...WAYS,
		screen: "dates-first",
		title: "Dates first",
		option: "C",
		html: `${LOOK}<style>.days i { font-style: normal }</style><h1>When do you go?</h1><div class="days" data-name="Dates">${days.join("")}</div><p>3 huts have beds these nights</p>${hut("Alder Hut", "6 beds left", "€38", true)}${main("Book Alder Hut", "pay")}`,
	},
	{
		...THEN,
		screen: "pay",
		title: "Pay",
		html: `${LOOK}<h1>Pay for Alder Hut</h1>${hut("Fri 12 to Sat 13 June", "2 beds", "€76")}<label data-name="Card number">Card number<input></label><p>You can cancel until Wed 10 June.</p>${main("Pay €76", "booked")}`,
	},
	{
		...THEN,
		screen: "booked",
		title: "Booked",
		html: `${LOOK}<div class="tick"><svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></div><h1>Your beds are booked</h1>${hut("Alder Hut", "Fri 12 to Sat 13 June", "2 beds")}<p>Check in from 15:00. The code for the door comes that morning.</p>${main("Show the way", "map-first")}`,
	},
] as const;

/** What the agent draws once people asked for the price and the beds. */
export const NEXT = [
	{ screen: "map-first", html: mapFirst("Book Alder Hut, €38") },
	{
		...THEN,
		screen: "choose-beds",
		title: "Choose beds",
		html: `${LOOK}<h1>Choose your beds</h1>${hut("Lower bunk", "By the window", "1", true)}${hut("Upper bunk", "By the window", "1", true)}${hut("Attic", "Shared, 4 mats", "0")}${main("Take 2 beds, €76", "pay")}`,
	},
] as const;
