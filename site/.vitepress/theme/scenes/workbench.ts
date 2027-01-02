import { asked, button, dots, pi, tab } from "../parts.ts";
import type { Scene } from "../player.ts";
import "./workbench.css";

const shape = (name: string, path: string): string =>
	`<svg class="i ${name}" viewBox="0 0 16 16" aria-hidden="true">${path}</svg>`;

const bench = shape("bench", '<path d="M2 6h12M3.5 6v7.5M12.5 6v7.5M5 6V3h6v3"/>');
const good = shape("good", '<circle cx="8" cy="8" r="6"/><path d="m5.5 8.2 1.8 1.8 3.3-3.6"/>');
const bad = shape("bad", '<circle cx="8" cy="8" r="6"/><path d="m6 6 4 4m0-4-4 4"/>');

const trying = `<p class="ran w">${dots} Trying the plugin</p>`;

const card = (about: string, mark: string, line: string, buttons: string): string =>
	`<div class="card tried"><div>${bench}<div><b>Deploys, tried in a test Pi</b><small>${about}</small></div></div><div>${mark}${line}</div><div class="last">${buttons}</div></div>`;

const view = (name: string, look: string, mark: string, remark = ""): string =>
	`<div class="view ${look}"><div class="mini"><i></i><i><u></u><u></u><u></u></i><i><u></u><b></b></i></div><span>${mark}${name}</span>${remark}</div>`;

const views = (viewer: string, remark = ""): string =>
	view("Light", "light", good) +
	view("Dark", "dark", good) +
	view("As a Viewer", "viewer", viewer, remark) +
	view("Phone", "phone", good);

const pane = `<div class="tabs"><span class="on">Try it <i class="state">${bad}</i></span><span>Update</span><span>Agents</span><span>Ship</span></div><div class="top"><h4>Test Pi with Deploys</h4><p>Made-up data. Your own Pi isn’t touched.</p></div><div class="views">${views(bad, "<small>Approve shows</small>")}</div><div class="card problem">${bad}<div><b>A Viewer sees a button they may not use</b><p>Pressing Approve as a Viewer answers “Not allowed”.</p>${button("Ask Pi to fix it", "outlined", "fix")}</div></div><div class="end"><p>Apply to your Pi once the problem is fixed</p>${button("Try again", "outlined")} ${button("Apply", "main", "apply")}</div>`;

export const scene: Scene = {
	start: pi({
		place: "My plugins",
		sessions: [{ title: "Show who waits", isOpen: true, isWorking: true }],
		tabs: tab("Chat", { isOpen: true }) + tab("Workbench", { id: "bench" }),
		main: asked("Show who a deploy waits for, and let that person approve it."),
	}),
	still: 1,
	beats: [
		{
			say: "The agent built a plugin for you, and tries it in a test Pi before yours gets it.",
			play: async (stage) => {
				stage.add(".log", trying);
				await stage.wait(1400);
				stage.remove(".w");
				stage.add(
					".log",
					card(
						"4 views, 1 problem",
						bad,
						"A Viewer sees Approve, and pressing it fails",
						button("Open the test Pi", "text") + button("See the views", "outlined", "see"),
					),
				);
			},
		},
		{
			say: "You see it in light, dark, on a phone and as a Viewer, where a button fails.",
			hold: 2000,
			play: async (stage) => {
				await stage.click("[data-id=see]");
				stage.pane(pane);
				stage.mark("[data-id=bench]", "on");
				await stage.wait(500);
			},
		},
		{
			say: "One press sends the problem to the agent. It fixes it and tries again.",
			hold: 500,
			play: async (stage) => {
				await stage.click("[data-id=fix]");
				stage.swap(".tried", '<div class="card older">Try it. A newer run took its place</div>');
				stage.add(".log", asked("A Viewer sees a button they may not use. Fix it, then try the plugin again."));
				stage.add(".log", trying);
				stage.fill(".problem", `<p class="ran">${dots} Trying it as a Viewer</p>`);
				await stage.wait(1700);
			},
		},
		{
			say: "Nothing fails now, so you can apply it to your own Pi.",
			hold: 2400,
			play: async (stage) => {
				stage.remove(".w");
				stage.add(
					".log",
					card(
						"4 views, no problems",
						good,
						"Nothing failed, for you or for a Viewer",
						button("See the views", "outlined"),
					),
				);
				stage.fill(".views", views(good));
				stage.fill(".state", good);
				stage.fill(".s span", "now");
				stage.remove(".problem");
				stage.fill(".end p", "Ready for your Pi");
				stage.mark(".end", "ready");
				await stage.wait(300);
				await stage.point("[data-id=apply]");
			},
		},
	],
};
