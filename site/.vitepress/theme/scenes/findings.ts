import { icon } from "../icons.ts";
import { asked, button, pi, ran, said, working } from "../parts.ts";
import type { Scene, Stage } from "../player.ts";
import "./findings.css";

const flag = '<svg class="i flag" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 21V4h14l-4 5 4 5H5"/></svg>';

const FIXES = [
	{ title: "Pressing Pay twice charges twice", who: "Anyone on a slow phone", said: "+15 lines", took: "+17 lines" },
	{
		title: "An old tab pays for an empty cart",
		who: "Shoppers with two tabs open",
		said: "+20 lines",
		took: "+64 lines",
	},
	{
		title: "The README names the old start command",
		who: "Anyone who sets the shop up",
		said: "+1 line",
		took: "+1 line",
	},
];

const LEFT = [
	{ title: "A name over 500 letters breaks the label", why: "The form stops at 80", lines: "+25 lines", id: "name" },
	{
		title: "A sale ends an hour late when the clocks change",
		why: "It happens on two nights a year",
		lines: "+60 lines",
		id: "clock",
	},
];

const choice = (isFix: boolean): string =>
	`<i class="${isFix ? "on" : ""}" data-id="fix">Fix</i><i class="${isFix ? "" : "on"}" data-id="leave">Leave</i>`;

const finding = (title: string, about: string, lines: string, isFix: boolean, id = ""): string =>
	`<div class="row ${id}"><div>${isFix ? `<b>${title}</b>` : title}<small>${about}</small></div><div class="side"><span class="pill">${choice(isFix)}</span><small>${lines}</small></div></div>`;

const total = (lines: number, fixes: number): string =>
	`<div><b>About ${lines} lines</b><small>Fixing all 7 would add 247</small></div>${button(`Fix ${fixes}`, "main", "go")}`;

const choose = (stage: Stage, isFix: boolean): void => {
	stage.fill(".row.name .pill", choice(isFix));
	stage.fill(".total", isFix ? total(61, 4) : total(36, 3));
};

export const scene: Scene = {
	start: pi({
		place: "Shop",
		sessions: [{ title: "Pay on one page", isOpen: true, isWorking: true }],
		main: asked("Review the last commit."),
	}),
	still: 2,
	beats: [
		{
			say: "You ask for a review of the last commit.",
			hold: 300,
			play: async (stage) => {
				stage.add(".log", working);
				await stage.wait(1000);
				stage.swap(".w", ran("Ran a script · 1 step"));
			},
		},
		{
			say: "It found seven things, and says which three are worth their code.",
			play: async (stage) => {
				stage.add(
					".log",
					`<div class="card found"><div>${flag}<b>7 findings, 3 worth fixing</b><small>+36 lines</small></div>${FIXES.map((fix) => `<div><span>${fix.title}</span><small>${fix.said}</small></div>`).join("")}<div><small>4 more I would leave</small>${button("See all", "text", "all")}${button("Fix 3", "main")}</div></div>`,
				);
				await stage.wait(1300);
			},
		},
		{
			say: "You choose for each one, and see what your choice adds.",
			hold: 700,
			play: async (stage) => {
				await stage.click("[data-id=all]");
				stage.pane(
					`<h4>7 findings</h4><h5>Somebody will hit these</h5>${FIXES.map((fix) => finding(fix.title, fix.who, fix.said, true)).join("")}<h5>Real, but not worth the code</h5>${LEFT.map((one) => finding(one.title, one.why, one.lines, false, one.id)).join("")}<div class="total">${total(36, 3)}</div>`,
				);
				await stage.wait(500);
				await stage.click(".row.name [data-id=fix]");
				choose(stage, true);
				await stage.wait(900);
				await stage.click(".row.name [data-id=leave]");
				choose(stage, false);
			},
		},
		{
			say: "It fixes only those, and tells you when a fix took more code than it said.",
			hold: 2400,
			play: async (stage) => {
				await stage.click("[data-id=go]");
				stage.fill(
					".found",
					`<div>${flag}<b>3 fixed, 4 left</b></div><div><small></small>${button("See all", "text")}</div>`,
				);
				stage.add(".log", asked("Fix only what I chose. I decided to leave the rest."));
				stage.pane(
					'<h4>7 findings</h4><h5>Fixed <small class="sum"></small></h5><div class="fixes"></div><h5 class="rest">Left (4)</h5>',
				);
				for (const { title, took, said: promised } of FIXES) {
					await stage.wait(500);
					const isMore = took === "+64 lines";
					stage.add(
						".fixes",
						`<div class="row">${icon("check")}<div>${title}<small>Said ${promised}</small>${isMore ? "<a>Ask for a smaller one</a>" : ""}</div><div class="side">${isMore ? `<b>${took}</b>` : `<small>${took}</small>`}</div></div>`,
					);
				}
				stage.fill(".sum", "+82 lines, said 36");
				stage.add(".log", said("The three are fixed and the tests pass."));
			},
		},
	],
};
