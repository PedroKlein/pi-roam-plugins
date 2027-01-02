import { icon } from "../icons.ts";
import { button } from "../parts.ts";
import type { Scene } from "../player.ts";

export const scene: Scene = {
	start: `<div class="desk"><div class="editor"><div class="dotsb"><i></i><i></i><i></i></div>${[62, 40, 55, 30, 0, 48, 70, 36, 52, 0, 44, 26].map((x) => `<u style="width:${x}%"></u>`).join("")}</div><div class="keys"><kbd>⌥</kbd><kbd>⇧</kbd><kbd>Space</kbd></div></div>`,
	still: 2,
	beats: [
		{
			say: "You are in another app when you notice a bug. Press the shortcut.",
			play: async (stage) => {
				await stage.wait(500);
				stage.mark(".keys", "down");
				await stage.wait(700);
				stage.add(
					".desk",
					`<div class="send"><div class="l"><span class="txt ph">What should get done?</span>${icon("mic")}</div><div class="ft"><span class="where"><small>Pi finds the place while you write</small></span>${button("Send", "main", "send")}</div></div>`,
				);
			},
		},
		{
			say: "Write it down, or say it.",
			play: async (stage) => {
				stage.mark(".txt", "ph", false);
				await stage.type(".txt", "Retry failed charges three times in payments-api.");
			},
		},
		{
			say: "It finds the right project for you.",
			play: async (stage) => {
				stage.fill(
					".where",
					`<span class="chip">${icon("arrow")}<b>Payments</b> in payments-api</span><small>You named payments-api</small>`,
				);
				await stage.wait(1100);
			},
		},
		{
			say: "An agent starts there. You are back in your editor.",
			hold: 2400,
			play: async (stage) => {
				await stage.click("[data-id=send]");
				const s = stage.find(".send");
				s.classList.add("sent");
				s.innerHTML = `${icon("check")}<span>Pi works on it in <b>Payments / payments-api</b>, new session</span><a>Open</a><a>Undo</a>`;
			},
		},
	],
};
