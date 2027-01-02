import "./presentations.css";
import { icon } from "../icons.ts";
import { asked, button, said } from "../parts.ts";
import type { Scene, Stage } from "../player.ts";

const DECK = "The last bus leaves too early";
const WALK_HOME = 38;
const BOARDINGS = [210, 187, 163, 150, 96, 30];

const people = Array.from({ length: 100 }, (_, index) => `<i${index < WALK_HOME ? ' class="on"' : ""}></i>`).join("");

const bars = BOARDINGS.map((count) => `<i style="height:${count / 2.2}%"></i>`).join("");

const SLIDES = [
	{
		title: DECK,
		notes: "Thank the three gates for the survey.",
		drawn: `<div class="slide s1"><svg viewBox="0 0 160 90" aria-hidden="true"><path class="grid" d="M90 0v90M110 0v90M130 0v90M150 0v90M80 20h80M80 45h80M80 70h80"/><path d="M90 80h12V47h26V28h18V12"/><circle cx="90" cy="80" r="2.4"/><circle cx="102" cy="47" r="2.4"/><circle cx="128" cy="28" r="2.4"/><circle cx="146" cy="12" r="2.4"/></svg><b>The last bus<br>leaves too early</b></div>`,
	},
	{
		title: "38 walk home",
		notes: "Let them count the dots. Everyone here has a colleague among them.",
		drawn: `<div class="slide s2"><b>Of 100 people who finish work after eleven, 38 walk home</b><div class="dots-100">${people}</div></div>`,
	},
	{
		title: "People board until one",
		notes: "Someone will ask about weekends: they are higher, not lower.",
		drawn: `<div class="slide s3"><b>People still board until one, wherever a bus still runs</b><div class="bars">${bars}</div></div>`,
	},
	{
		title: "One more bus an hour",
		notes: "",
		drawn: '<div class="slide s4"><b>One more bus an hour, with the drivers we have</b><div class="stops"><i></i><i></i><i></i></div></div>',
	},
] as const;

type At = 0 | 1 | 2;

const face = (letter: string): string => `<i class="face ${letter === "B" ? "ben" : ""}">${letter}</i>`;

const presenter = `<div class="dark"><div class="head"><b>${DECK}</b><span>Only you see this</span><div class="who">Nobody is watching yet</div></div><div class="mine"></div></div>`;

const shown = (at: At, time: string): string => {
	const after = SLIDES[(at + 1) as 1 | 2 | 3];
	return `<div class="main-slide">${SLIDES[at].drawn}</div><div class="beside"><span>Next: ${after.title}</span><div class="small">${after.drawn}</div></div><p class="notes">${SLIDES[at].notes}</p><div class="desk-row"><div><span>Time</span><b>${time}</b></div><div><span>Slide</span><b>${at + 1}</b></div><button tabindex="-1" class="go" data-id="next">Next${icon("right")}</button></div>`;
};

const watching = (at: At): string =>
	`<div class="dark"><div class="theirs">${SLIDES[at].drawn}</div><div class="foot-bar">${face("A")}<b>Ana is presenting</b><span class="at">Slide ${at + 1} of 6</span><button tabindex="-1" data-id="around">Look around</button></div></div>`;

const alone = (at: At): string =>
	`<div class="dark"><div class="theirs">${SLIDES[at].drawn}</div><div class="foot-bar"><b class="self">You’re looking around by yourself</b><button tabindex="-1" data-id="prev" aria-label="Previous slide"><svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="m15 6-6 6 6 6"/></svg></button><button tabindex="-1" data-id="back">Back to Ana</button></div></div>`;

const turn = (stage: Stage, at: At, time: string): void => {
	stage.fill(".mine", shown(at, time));
};

const frame = (id: string, name: string, letter: string, page: string): string =>
	`<div class="one ${id}"><div class="owner">${face(letter)}${name}</div><div class="screen">${page}</div></div>`;

export const scene: Scene = {
	start: `<div class="desk room">${frame(
		"ana",
		"Ana",
		"A",
		`<div class="light"><div class="log"><div class="deck">${SLIDES[0].drawn}<h5>${DECK}</h5><small>6 slides, about 10 minutes</small><div class="act">${button(`${icon("play")}Present`, "outlined", "present")}${button("Open", "main")}</div></div>${said("Six slides, about ten minutes.")}</div></div>`,
	)}${frame(
		"ben",
		"Ben",
		"B",
		`<div class="light"><div class="log">${asked("Is the committee on Tuesday?")}${said("Yes, and Ana has the slides ready.")}</div><div class="composer"><span>Message Pi…</span></div><div class="below"></div></div>`,
	)}</div>`,
	still: 2,
	beats: [
		{
			say: "Present straight from the session. Your notes and the clock are only for you.",
			hold: 1200,
			play: async (stage) => {
				await stage.wait(400);
				await stage.click("[data-id=present]");
				stage.fill(".ana .screen", presenter);
				turn(stage, 0, "0:00");
				stage.fill(".below", `<span>Ana is presenting <b>${DECK}</b></span>${button("Watch", "main", "watch")}`);
			},
		},
		{
			say: "Ben joins from his own session. He sees the slide, and not your notes.",
			hold: 1000,
			play: async (stage) => {
				await stage.click("[data-id=watch]");
				stage.fill(".ben .screen", watching(0));
				stage.fill(".who", `${face("B")}Ben is watching`);
			},
		},
		{
			say: "Go on, and his slide goes on with yours.",
			hold: 1700,
			play: async (stage) => {
				await stage.click("[data-id=next]");
				turn(stage, 1, "0:48");
				stage.fill(".ben .screen", watching(1));
			},
		},
		{
			say: "He can look at an earlier slide again while you talk on.",
			hold: 900,
			play: async (stage) => {
				await stage.click("[data-id=around]");
				stage.fill(".ben .screen", alone(1));
				await stage.click("[data-id=prev]");
				stage.fill(".ben .screen", alone(0));
				await stage.wait(300);
				turn(stage, 2, "1:35");
			},
		},
		{
			say: "One press, and he is back at the slide you are on.",
			hold: 2400,
			play: async (stage) => {
				await stage.click("[data-id=back]");
				stage.fill(".ben .screen", watching(2));
			},
		},
	],
};
