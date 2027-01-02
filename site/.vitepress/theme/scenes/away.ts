import { icon } from "../icons.ts";
import { asked, button, logo, pi, working } from "../parts.ts";
import type { Scene } from "../player.ts";

export const scene: Scene = {
	start: `<div class="desk lunch">${pi({ place: "Storefront", sessions: [{ title: "Move sessions to Postgres", isOpen: true, isWorking: true }], bar: `<span class="cup on">${icon("cup")}</span>${icon("bell")}`, main: asked("Move the login sessions out of memory.") + working })}<div class="other"><div class="dotsb"><i></i><i></i><i></i></div><h5>Lunch places</h5><u style="width:80%"></u><u style="width:60%"></u><u style="width:72%"></u><u style="width:40%"></u></div></div>`,
	still: 1,
	beats: [
		{
			say: "An agent works. Your Mac stays awake, and you do something else.",
			play: async (stage) => {
				await stage.wait(800);
				stage.mark(".other", "up");
				await stage.wait(900);
			},
		},
		{
			say: "It needs an answer, so a notification comes.",
			play: async (stage) => {
				stage.add(
					".desk",
					`<div class="note">${logo}<div><b>Move sessions to Postgres</b><span>Storefront</span><p>Postgres or Redis?</p><div>${button("Postgres", "plain", "pg")}${button("Redis")}${button("Open")}</div></div></div>`,
				);
				await stage.wait(1200);
			},
		},
		{
			say: "Answer right there, without opening Pi.",
			play: async (stage) => {
				await stage.click("[data-id=pg]");
				stage.remove(".note");
				await stage.wait(600);
			},
		},
		{
			say: "And hear when it is done.",
			hold: 2400,
			play: async (stage) => {
				stage.add(
					".desk",
					`<div class="note">${logo}<div><b>Move sessions to Postgres</b><span>Storefront · 12 min</span><p>Sessions now live in Postgres.</p></div></div>`,
				);
			},
		},
	],
};
