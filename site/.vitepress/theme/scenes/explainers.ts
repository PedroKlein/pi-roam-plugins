import "./explainers.css";
import { icon } from "../icons.ts";
import { button } from "../parts.ts";
import type { Scene, Stage } from "../player.ts";
import { large, writing } from "./artifacts.ts";

const SAVES = 13;

const LANES = [
	{ name: "Answer you", task: 9, parts: { todo: [2, 3], running: [3, 5], waiting: [5, 9], again: [9, 10] } },
	{ name: "Run the tests", task: 12, parts: { todo: [5, 6], running: [6, 8] } },
	{ name: "Answer again", task: 14, parts: { todo: [10, 11], running: [11, 13] } },
] as const;

const lane = ({ name, task, parts }: (typeof LANES)[number]): string =>
	`<div class="lane"><div><b>${name}</b><small>task ${task}</small></div><div class="cells">${Object.entries(parts)
		.map(([look, [from, to]]) => `<i class="${look}" style="grid-column:${from}/${to}"></i>`)
		.join("")}</div></div>`;

const numbers = Array.from({ length: SAVES }, (_, index) => `<span data-id="s${index + 1}">${index + 1}</span>`).join(
	"",
);

const source = (id: string): string =>
	`<p class="source"><i></i><u data-id="${id}">Recorded, December 30</u><u>Read in tasks.md</u></p>`;

const parts = (more: string): string =>
	`<div class="parts"><p class="on"><b>1</b>Each step is saved before the next one starts</p>${more}<p><b>2</b>Pull the plug, and it goes on</p></div>`;

const page = `<div class="page">${parts('<div class="grown-here"></div>')}<div class="read"><h4>Each step is saved before the next one starts</h4><p class="intro">You ask “Do the API tests pass?”. That takes 13 saves. Press one.</p>${LANES.map(lane).join("")}<div class="lane axis"><b>Save</b><div class="cells">${numbers}</div></div><p class="now">Save 1: your question is stored, and nothing is to do yet.</p><div class="answer"></div><div class="first">${source("src")}<div class="next-part"><h4>Pull the plug, and it goes on</h4><p>The next process reads the same file and does what is still to do.</p></div></div></div></div>`;

const record = (name: string, about: string): string => `<div><b>${name}</b><small>${about}</small></div>`;

const panel = `<div class="panel"><h5>What save 5 wrote</h5><p>Three records in one save: all of them are written, or none.</p><div class="records">${record("Entry 3, new", "“I’ll run the tests.”")}${record("Task 12, new", "Run them.")}${record("Task 9, changed", "Now waits for task 12.")}</div></div>${source("src5")}`;

const press = async (stage: Stage, from: number, to: number, now: string): Promise<void> => {
	await stage.click(`[data-id=s${to}]`);
	stage.mark(`[data-id=s${from}]`, "at", false);
	stage.mark(`[data-id=s${to}]`, "at");
	stage.fill(".now", `Save ${to}: ${now}`);
};

export const scene: Scene = {
	start: `<div class="scene-artifacts"><div class="scene-explainers start">${large("How Pi keeps your work", "", page).replace('data-id="s1"', 'data-id="s1" class="at"')}</div></div>`,
	still: 2,
	beats: [
		{
			say: "Ask how something works, and you get a page you can press and try.",
			hold: 1100,
			play: async (stage) => {
				await stage.wait(500);
				await press(stage, 1, 3, "Answer you is running.");
				await stage.wait(500);
				await press(stage, 3, 5, "Answer you is waiting for another, Run the tests is to do.");
			},
		},
		{
			say: "Something isn’t clear? Point at it and ask right there.",
			hold: 500,
			play: async (stage) => {
				stage.mark("[data-id=s5]", "asked");
				stage.add("[data-id=s5]", '<em data-id="ask">?</em>');
				await stage.click("[data-id=ask]");
				stage.add(
					".work",
					writing(
						"Save 5, on “Each step is saved…”",
						button("Comment", "outlined") + button("Explain this", "main", "go"),
					),
				);
				await stage.type(".txt", "What exactly is written here?");
				await stage.click("[data-id=go]");
				stage.remove(".writing");
				stage.remove("[data-id=ask]");
				stage.fill(".answer", '<p class="busy">Pi is explaining Save 5</p>');
			},
		},
		{
			say: "The answer opens below the picture, and stays part of the page.",
			hold: 1900,
			play: async (stage) => {
				await stage.wait(900);
				stage.mark(".start", "grown");
				stage.mark("[data-id=s5]", "asked", false);
				stage.fill(".answer", "");
				stage.add(".answer", `<div>${panel}</div>`);
				stage.fill(".grown-here", '<p class="sub">What save 5 wrote <em>New</em></p>');
			},
		},
		{
			say: "Each part says where it comes from, so you can check it yourself.",
			hold: 2400,
			play: async (stage) => {
				await stage.click("[data-id=src5]");
				stage.add(
					".work",
					`<div class="from"><h5>Where this comes from${icon("close")}</h5><b>Recorded</b><code>node record.mjs &gt; saves.json</code><small>December 30, 07:04 PM</small><a>Show the recording</a></div>`,
				);
			},
		},
	],
};
