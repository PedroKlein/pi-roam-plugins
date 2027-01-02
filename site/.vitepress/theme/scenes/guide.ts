import "./guide.css";
import { icon } from "../icons.ts";
import { asked, button, cardHead, logo, said, tab } from "../parts.ts";
import type { Scene, Stage } from "../player.ts";

const STOPS = ["Ask", "Plan", "Mockups", "Guard", "Annotate", "ADHD", "Tree"];

const plugin = (name: string, isOn = true): string =>
	`<div><b>${name}</b>${isOn ? `${icon("check")}On` : "Not added"}</div>`;

const list = `<aside><h4>Guide</h4><small>7 of 27 plugins added</small><h5>Decide and steer</h5>${["Ask", "Plan", "Mockups", "Annotate", "ADHD", "Tree"].map((name) => plugin(name)).join("")}<h5>Let agents work, safely</h5>${plugin("Guard")}${plugin("Sandboxes", false)}${plugin("Coordinator", false)}${plugin("Web", false)}</aside>`;

const does = [
	["Ask", "Have a choice explained, then answer"],
	["Plan", "Leave the agent a note on a step"],
	["Guard", "Stop a delete, and say what to do instead"],
	["Annotate", "Correct a few words of its answer"],
	["Tree", "Go back and take another way"],
];

const welcome = `<div class="hello"><h3>Learn your plugins by using them</h3><p>A practice session with a scripted agent. It uses no model and costs nothing.</p><dl>${does.map(([name, text]) => `<dt>${name}</dt><dd>${text}</dd>`).join("")}</dl><div>${button("Start the tour", "main", "start")}</div></div>`;

/** The tour's card, standing at `stop`. */
const tour = (stop: string, title: string, text: string): string => {
	const at = STOPS.indexOf(stop);
	const chips = STOPS.map(
		(name, index) =>
			`<span class="${index === at ? "here" : index < at ? "seen" : ""}" data-id="to-${name}">${name}</span>`,
	).join("");
	return `<div class="chips">${chips}</div><h4>${title}</h4><p>${text}</p><div class="act"><span></span>${button("Back", "text")}${button("End the tour", "text")}${button("Next", "main")}</div>`;
};

const ring = (what: string, label: string): string =>
	`<span class="ring">${what}</span><span class="tip">${label}</span>`;

const practice = `<header>${tab("Chat", { isOpen: true })}<b>Practice</b></header><div class="log">${asked("Add a sign-in page to the shop.")}</div><div class="card tour"></div><div class="composer"><span>Message Pi…</span></div>`;

const guide = (stage: Stage, stop: string, title: string, text: string): void => {
	stage.fill(".tour", tour(stop, title, text));
};

export const scene: Scene = {
	start: `<div class="guide"><div class="top">${logo}<a>Ana</a></div><div class="under">${list}<div class="body">${welcome}</div></div></div>`,
	still: 2,
	beats: [
		{
			say: "You added a few plugins. The guide shows you how to use them.",
			hold: 200,
			play: async (stage) => {
				await stage.wait(1500);
				await stage.click("[data-id=start]");
			},
		},
		{
			say: "You practise with a scripted agent, so nothing costs money and no answer is wrong.",
			hold: 1500,
			play: async (stage) => {
				stage.fill(".body", practice);
				guide(
					stage,
					"Ask",
					"Not sure what a choice means? Ask before you answer.",
					"It opens beside the chat, and only you see it.",
				);
				await stage.wait(300);
				stage.add(
					".log",
					`<div class="card ask">${cardHead("msg", "Question")}<h4>Where should login sessions live?</h4><div class="opt"><i></i><div>Postgres</div>${icon("info")}</div><div class="opt"><i></i><div>Redis</div><span class="tip">Explain Redis</span><span class="ring">${icon("info")}</span></div></div>`,
				);
				await stage.wait(600);
			},
		},
		{
			say: "The tour marks what to press. Here Guard holds a delete, and you say no.",
			hold: 1700,
			play: async (stage) => {
				await stage.click("[data-id=to-Guard]");
				stage.remove(".ask");
				guide(
					stage,
					"Guard",
					"Say no, and what to do instead.",
					"This is a practice folder, so any answer is safe.",
				);
				stage.add(
					".log",
					`<div class="card held">${cardHead("shield", "Guard")}<h4>Recursive delete</h4><pre><mark>rm -rf old-login</mark></pre><div class="act">${ring(button("Deny", "text", "deny"), "Say no here")}<span></span>${button("Allow once", "main")}</div></div>`,
				);
				await stage.wait(500);
			},
		},
		{
			say: "You answer as you would in real work, and the agent reads your words.",
			hold: 500,
			play: async (stage) => {
				await stage.click("[data-id=deny]");
				stage.fill(
					".held .act",
					`<div class="fld"><div>What should it do instead? <span class="tip">Say what to do instead</span></div><span class="ring"><span class="txt"></span></span></div>${button("Deny", "main", "no")}`,
				);
				await stage.type(".txt", "Keep it for now.");
				await stage.click("[data-id=no]");
			},
		},
		{
			say: "That was Guard. The tour goes on to the next plugin, seven in all.",
			hold: 2400,
			play: async (stage) => {
				stage.swap(
					".held",
					`<div class="card">${cardHead("shield", "Guard")}<p>Denied: Keep it for now.</p></div>`,
				);
				stage.add(
					".log",
					said(
						`The sign-in page is in. The old login stays, because you said no.<br>A session lasts ${ring("30 days", "Select some words")}`,
					),
				);
				guide(
					stage,
					"Annotate",
					"30 days is too long? Mark it and say so.",
					"Your notes wait in the message box and go out together.",
				);
				await stage.wait(300);
			},
		},
	],
};
