import { icon } from "../icons.ts";
import { asked, button, dots, pi, row, said } from "../parts.ts";
import type { Scene } from "../player.ts";
import "./adhd.css";

const ring =
	'<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="m8 12 3 3 5-6"/><circle cx="12" cy="12" r="9"/></svg>';

const pill = (text: string): string =>
	`${icon("check")}<span>${text}</span>${button("Change", "text")}${button("Undo", "text")}`;

const todo = (text: string, about: string): string =>
	`<div class="todo"><i></i><div>${text}<small>${about}</small></div></div>`;

const desk = `<div class="over"><div class="sheet"><header><h4>Desk</h4><small>Only you see this</small>${icon("close")}</header><div class="write">Write anything…${icon("plus")}</div><h5>Next <small>2</small></h5>${todo("Update the deploy notes", "From Login sessions, in Shop")}${todo("Renew the certificate of the home server", "now")}<h5>Coming back <small>1</small></h5><div class="todo back"><b>Monday</b><div>Ask Rui who owns the staging db</div></div></div></div>`;

export const scene: Scene = {
	start: pi({
		place: "Shop",
		nav: row("check", "Desk", "desk").replace(icon("check"), ring),
		sessions: [{ title: "Login sessions", isOpen: true, isWorking: true }],
		main:
			asked("Move the login sessions out of memory. A restart logs everyone out.") +
			said("I'll keep them in Postgres, in a table with an expiry, and read them through a small store.") +
			asked("Go ahead."),
	}),
	still: 1,
	beats: [
		{
			say: "The tests run, and something else comes to your mind.",
			hold: 300,
			play: async (stage) => {
				stage.add(
					".log",
					`<p class="ran run">${dots} Running <code>sh test.sh sessions</code><span class="secs">1s</span></p>`,
				);
				for (const seconds of [2, 3]) {
					await stage.wait(700);
					stage.fill(".secs", `${seconds}s`);
				}
			},
		},
		{
			say: "One shortcut, and you write it down as it comes.",
			hold: 700,
			play: async (stage) => {
				stage.add(".app", '<div class="keys"><kbd>⌘</kbd><kbd>⇧</kbd><kbd>K</kbd></div>');
				await stage.wait(600);
				stage.mark(".keys", "down");
				await stage.wait(300);
				stage.remove(".keys");
				stage.add(
					".app",
					'<div class="over"><div class="paper"><span class="words"></span><p><kbd>Enter</kbd>keeps it, and you are back where you were</p></div></div>',
				);
				await stage.type(".words", "monday: ask Rui who owns the staging db");
			},
		},
		{
			say: "It finds the right day for it, and you never left your session.",
			hold: 1000,
			play: async (stage) => {
				stage.mark(".paper kbd", "hit");
				await stage.wait(250);
				stage.remove(".over");
				stage.add(".app", `<div class="told">${pill("Kept. Finding its place…")}</div>`);
				stage.fill(".secs", "8s");
				await stage.wait(1100);
				stage.fill(".told", pill("Kept for <b>Monday</b>"));
				stage.fill(".secs", "9s");
			},
		},
		{
			say: "It waits on your Desk and comes back on Monday. Only you see it.",
			hold: 2400,
			play: async (stage) => {
				// The sidebar, and Desk with it, is hidden on a phone.
				if (stage.find("[data-id=desk]").offsetParent !== null) {
					await stage.click("[data-id=desk]");
				}
				stage.remove(".told");
				stage.add(".app", desk);
				await stage.wait(700);
				stage.mark(".back", "lit");
			},
		},
	],
};
