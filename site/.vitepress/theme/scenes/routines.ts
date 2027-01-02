import { icon } from "../icons.ts";
import { asked, button, cardHead, pi } from "../parts.ts";
import type { Scene } from "../player.ts";

export const scene: Scene = {
	start: pi({
		place: "Webshop",
		nav: `<div class="n">${icon("clock")}Routines</div>`,
		sessions: [{ title: "Release check", isOpen: true }],
		main: asked("Every workday morning, check if a dependency has a new major version."),
	}),
	still: 1,
	beats: [
		{
			say: "You say what should happen, and when.",
			play: async (stage) => {
				await stage.wait(900);
			},
		},
		{
			say: "The agent drafts a routine. Nothing runs until you turn it on.",
			play: async (stage) => {
				stage.add(
					".log",
					`<div class="card">${cardHead("clock", "A routine to turn on")}<h4>Release check</h4><dl><dt>Starts</dt><dd>Weekdays at 08:30</dd><dt>Only if</dt><dd><code>npm outdated</code> prints something new</dd><dt>Does</dt><dd>See if one of our main dependencies has a new major version. Say what it breaks here.</dd><dt>Limits</dt><dd>30 min and $1 a run. Pauses after 3 failures in a row.</dd></dl><div class="act">${button("Not now", "text")}<span></span>${button("Try it once", "outlined")}${button("Turn on", "main", "on")}</div></div>`,
				);
				await stage.wait(1500);
			},
		},
		{
			say: "One press, and it is on.",
			play: async (stage) => {
				await stage.click("[data-id=on]");
				stage.fill(".act", `<span class="ok">${icon("check")}Turned on</span>`);
			},
		},
		{
			say: "Next morning it runs by itself, and writes only when something matters.",
			hold: 2600,
			play: async (stage) => {
				stage.fill(".log", `<div class="skip">Next morning, 08:30</div>`);
				await stage.wait(900);
				stage.mark(".inbox", "new");
				stage.add(
					".log",
					`<div class="card">${cardHead("inbox", "Inbox · Release check", "now")}<h4>Express 6 is out: two routes here need a change</h4><p>The checkout and the webhook still use a pattern that Express 6 drops.</p><div class="act">${button("Open the run", "text")}<span></span>${button("Got it", "main")}</div></div>`,
				);
			},
		},
	],
};
