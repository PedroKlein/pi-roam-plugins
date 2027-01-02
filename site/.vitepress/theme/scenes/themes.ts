import { icon } from "../icons.ts";
import { asked, pi, said } from "../parts.ts";
import type { Scene, Stage } from "../player.ts";
import "./themes.css";

type Theme = "latte" | "tokyo" | "everforest";

const prompt = '<div class="l"><b>~</b> <i>❯</i> <span class="now"></span></div>';

const window = pi({
	place: "Storefront",
	sessions: [{ title: "Slow orders page", isOpen: true }],
	main:
		asked("Why is the orders page slow?") +
		said("It asked for each customer on its own. It asks once now.") +
		"<ul><li><b>Before:</b> 41 queries, 900 ms</li><li><b>After:</b> 2 queries, 60 ms</li></ul>" +
		'<pre><u>// One query for the whole page.</u>\n<b>const</b> ids = orders.<i>map</i>(customerOf);\n<b>return</b> db.<i>find</i>(<s>"customers"</s>, ids);</pre>',
});

const phone = `<div class="phone"><div class="ph">${icon("right")}<b>Slow orders page</b></div>${asked("Why is the orders page slow?")}${said("It asks once now.")}<pre><b>return</b> db.<i>find</i>(ids)</pre><div class="box">Message Pi…</div></div>`;

const change = async (stage: Stage, command: string, from: Theme, to: Theme): Promise<void> => {
	await stage.type(".now", `themes set ${command}`);
	await stage.wait(350);
	stage.mark(".now", "now", false);
	stage.add(".term .ls", prompt);
	stage.mark(".themed", from, false);
	stage.mark(".themed", to);
};

export const scene: Scene = {
	start: `<div class="themed latte">${window}<div class="term"><div class="dotsb"><i></i><i></i><i></i></div><div class="ls">${prompt}</div></div></div>`,
	still: 2,
	beats: [
		{
			say: "You switch the theme in your terminal, and Pi changes with it.",
			hold: 1500,
			play: async (stage) => {
				await stage.wait(700);
				await change(stage, "tokyonight", "latte", "tokyo");
			},
		},
		{
			say: "Every theme of yours works, and code gets its colours too.",
			hold: 1500,
			play: async (stage) => {
				await change(stage, "everforest", "tokyo", "everforest");
			},
		},
		{
			say: "Your phone has them too, like every device you open this Pi on.",
			hold: 1300,
			play: async (stage) => {
				stage.add(".themed", phone);
				await stage.wait(900);
			},
		},
		{
			say: "Terminal, Pi and phone change at once. There is nothing to set in Pi.",
			hold: 2400,
			play: async (stage) => {
				await change(stage, "catppuccin-latte", "everforest", "latte");
			},
		},
	],
};
