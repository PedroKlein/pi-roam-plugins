import { type Icon, icon } from "../icons.ts";
import { asked, button, dots, pi, ran, row, said, working } from "../parts.ts";
import type { Scene } from "../player.ts";
import "./pull-requests.css";

const state = (name: Icon, text: string, look = ""): string =>
	`<span class="state ${look}">${icon(name)}${text}</span>`;

const request = (id: string, title: string, from: string, now: string): string =>
	`<div class="pr" data-id="${id}"><div><b>${title}</b><small>${from}</small></div>${now}</div>`;

const list = `<div class="pulls"><h4>Pull requests</h4>${[
	request(
		"retry",
		"Retry failed payments",
		"shop 142, from Retry payments",
		state("close", "2 checks failed", "bad") + button("Have Pi fix it", "main", "fix"),
	),
	request("login", "Keep logins after a restart", "shop 140, from Login sessions", state("clock", "Checks running")),
	request("backup", "Nightly backup job", "shop 137, from Backup job", state("check", "Merged today", "good")),
].join("")}<div>${button("Clean up", "outlined", "clean")}</div></div>`;

const sessions = [
	{ title: "Retry payments", at: "1h", id: "session" },
	{ title: "Login sessions", at: "2h" },
	{ title: "Backup job", at: "1d", id: "old" },
];

export const scene: Scene = {
	start: pi({
		place: "Shop",
		nav: row("pull", "Pull requests", "row"),
		sessions,
		main: said("What should we do next?"),
		hasComposer: false,
	}),
	still: 0,
	beats: [
		{
			say: "Your pull requests are in one list, and the ones that need you come first.",
			hold: 1800,
			play: async (stage) => {
				await stage.wait(500);
				await stage.click("[data-id=row]");
				stage.fill(".log", list);
			},
		},
		{
			say: "Two checks failed. One press sends them to the session that opened it.",
			hold: 1200,
			play: async (stage) => {
				await stage.click("[data-id=fix]");
				stage.swap("[data-id=retry] .state", state("clock", "Pi is on it"));
				stage.remove("[data-id=fix]");
				stage.fill("[data-id=session] span", dots);
			},
		},
		{
			say: "That session still knows its change. It reads the log, fixes the cause and pushes.",
			hold: 1600,
			play: async (stage) => {
				await stage.click("[data-id=session]");
				stage.fill(".log", asked("lint and test failed on pull request 142. Fix the cause and push."));
				stage.add(".log", working);
				await stage.wait(1500);
				stage.remove(".w");
				stage.add(".log", ran("Read 2 logs, edited 1 file"));
				stage.add(".log", said("The retry slept in the test too. It uses a clock the test can move now. Pushed."));
				stage.fill("[data-id=session] span", "now");
			},
		},
		{
			say: "After the merge, the session, its worktree and its branch go in one press.",
			hold: 2400,
			play: async (stage) => {
				await stage.click("[data-id=row]");
				stage.fill(".log", list);
				stage.swap("[data-id=retry] .state", state("check", "Ready to merge", "good"));
				stage.swap("[data-id=fix]", button("Merge", "main"));
				await stage.click("[data-id=clean]");
				stage.mark("[data-id=backup]", "gone");
				await stage.wait(500);
				stage.remove("[data-id=backup]");
				stage.remove("[data-id=clean]");
				stage.remove("[data-id=old]");
			},
		},
	],
};
