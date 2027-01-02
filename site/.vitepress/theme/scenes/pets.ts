import { asked, button, pi, said, showPet } from "../parts.ts";
import type { Scene } from "../player.ts";

export const scene: Scene = {
	start: `<div class="petw">${pi({
		place: "Shop",
		sessions: [
			{ title: "Move sessions to Postgres", isWorking: true },
			{ title: "Update the checkout copy", isOpen: true },
		],
		main:
			asked("Make the checkout copy shorter and friendlier.") +
			said(
				"I shortened the four checkout steps and the error messages. The last step now names the day the parcel arrives.",
			),
	})}<div class="pip"></div></div>`,
	still: 1,
	beats: [
		{
			say: "Pip lives in your sidebar, and has his own things to do.".replace("his own", "its own"),
			play: async (stage) => {
				showPet(stage.find(".pip"), "Pip", "work");
				await stage.wait(1400);
			},
		},
		{
			say: "An agent in another session asks something. Pip brings it to where you type.",
			play: async (stage) => {
				const p = stage.find(".pip");
				stage.mark(".inbox", "new");
				showPet(p, "Pip", "walk");
				p.classList.add("there");
				await stage.wait(2300);
				showPet(p, "Pip", "ask");
				stage.add(
					".petw",
					`<div class="mail"><small>Mail! It's for you.</small><b>Which store should login sessions use?</b><small>Root › Shop › Move sessions to Postgres</small><div>${button("Postgres", "outlined", "pg")}${button("Redis", "outlined")}<span></span>${button("Later", "text")}${button("Open", "text")}</div></div>`,
				);
				await stage.wait(1300);
			},
		},
		{
			say: "One press answers it. You never left your chat.",
			play: async (stage) => {
				await stage.click("[data-id=pg]");
				stage.remove(".mail");
				stage.mark(".inbox", "new", false);
				showPet(stage.find(".pip"), "Pip", "done");
				await stage.wait(1000);
			},
		},
		{
			say: "Then it goes home and sleeps.",
			hold: 2400,
			play: async (stage) => {
				const p = stage.find(".pip");
				showPet(p, "Pip", "walk");
				p.classList.remove("there");
				p.classList.add("back");
				await stage.wait(2300);
				p.classList.remove("back");
				showPet(p, "Pip", "sleep");
			},
		},
	],
};
