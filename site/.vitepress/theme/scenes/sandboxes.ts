import { icon } from "../icons.ts";
import { asked, button, pi, ran, said } from "../parts.ts";
import type { Scene } from "../player.ts";

export const scene: Scene = {
	start: pi({
		place: "webshop",
		sessions: [{ title: "Basket a cent off", isOpen: true, isWorking: true }],
		tabs: `<span class="tab on">Chat</span><span class="tab" data-id="tab">${icon("box")}Sandbox</span>`,
		main: asked("The basket is a cent off with three items. Find out why and fix it."),
	}),
	still: 2,
	beats: [
		{
			say: "The session runs in a container of its own, on a copy of your code.",
			play: async (stage) => {
				stage.add(".log", ran("Ran a command · 1 step"));
				await stage.wait(900);
				stage.add(
					".log",
					said(
						"Each line was rounded before adding. I round once, on the total, and added a test with three items.",
					),
				);
			},
		},
		{
			say: "See what it changed.",
			play: async (stage) => {
				await stage.click("[data-id=tab]");
				stage.mark(".pane", "open");
				stage.fill(
					".pane",
					`<div class="in"><h4>${icon("box")} webshop, in a sandbox</h4><p>Running</p><hr><div class="chg"><b>1 commit only the sandbox has</b></div></div>`,
				);
				for (const f of ["M src/basket.ts|+1|−1", "M src/price.ts|+1|−1", "A test/rounding.test.ts|+7|−0"]) {
					const [n, a, d] = f.split("|");
					stage.add(".chg", `<div class="file">${n}<i>${a}</i><s>${d}</s></div>`);
					await stage.wait(260);
				}
			},
		},
		{
			say: "Bring it back when you like it.",
			play: async (stage) => {
				stage.add(".chg", button("Bring back", "main", "bb"));
				await stage.wait(700);
			},
		},
		{
			say: "You get a branch. What you have open stays as it is.",
			hold: 2400,
			play: async (stage) => {
				await stage.click("[data-id=bb]");
				stage.fill(
					".chg",
					`<b>Nothing to bring back</b><p>Your folder has all the sandbox has.</p><span class="ok">${icon("check")}Brought back to branch</span><code>sandbox/the-basket-is-a-cent-off-with-three</code>`,
				);
			},
		},
	],
};
