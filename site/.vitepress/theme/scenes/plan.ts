import "./plan.css";
import { icon } from "../icons.ts";
import { asked, button, pi, said } from "../parts.ts";
import type { Scene, Stage } from "../player.ts";

const STEPS = [
	{ name: "Read how the shop keeps accounts", result: "One accounts table, no sessions yet" },
	{ name: "Add the sessions table", result: "Runs both ways" },
	{ name: "Build the sign-in page", result: "All three cases have a test" },
	{ name: "Create the key for the mail service", result: "" },
	{ name: "Send the reset mail", result: "Arrived on staging" },
	{ name: "Open the pull request", result: "Ready for review" },
] as const;

const ring = (look: "done" | "now" | "open"): string =>
	`<i class="ring ${look}">${look === "done" ? icon("check") : ""}</i>`;

const note = (look: "done" | "now" | "you", text: string): string =>
	`<p class="ran">${look === "you" ? icon("user") : ring(look)}${text}</p>`;

const step = (mark: string, name: string, about: string, look = "", after = ""): string =>
	`<div class="step ${look}">${mark}<div><b>${name}</b>${about === "" ? "" : `<small class="about">${about}</small>`}</div>${after}</div>`;

const bar = (done: number): string =>
	`<div class="bar">${STEPS.map((_, index) => `<i${index < done ? ' class="on"' : ""}></i>`).join("")}</div><small>${done} of 6 done</small>`;

const line = (word: string, name: string, done: number, look: "now" | "done"): string =>
	`<div class="line ${look}" data-id="line">${ring(look)}<b>${word}</b><span>${name}</span><small>${done} of 6</small>${icon("right")}</div>`;

const card = (about: string): string =>
	`<div class="card planned">${icon("list")}<div><b>Add a sign-in page</b><small class="about">${about}</small></div><a>Open</a></div>`;

const finished = (): string =>
	STEPS.map(({ name, result }) => step(result === "" ? icon("user") : ring("done"), name, result)).join("");

const pane = `<h4>Add a sign-in page</h4><div class="count">${bar(2)}</div>
<div class="open-steps"><h5>Now</h5>${step(ring("now"), "Build the sign-in page", "The form works, errors are next", "now")}
<div class="yours"><h5>Your step</h5>${step(icon("user"), "Create the key for the mail service", "Save it as MAIL_KEY in the project’s secrets.", "you", button("Done", "outlined", "done"))}</div>
<h5>Next</h5>${step(ring("open"), "Send the reset mail", "After: Build the sign-in page")}</div>
<div class="closed"><h5>Done</h5>${step(ring("done"), STEPS[0].name, "")}${step(ring("done"), STEPS[1].name, "")}</div>`;

const finish = async (stage: Stage, count: number, name: string): Promise<void> => {
	stage.add(".log", note("done", `Finished: ${name}`));
	stage.fill(".count", bar(count));
	await stage.wait(550);
};

export const scene: Scene = {
	start: pi({
		place: "Storefront",
		sessions: [{ title: "Sign-in page", isOpen: true, isWorking: true }],
		main: asked("Add a sign-in page to the shop, with a password reset by mail."),
	}),
	still: 1,
	beats: [
		{
			say: "The agent plans a big task first, and marks the step only you can do.",
			hold: 1100,
			play: async (stage) => {
				await stage.wait(500);
				stage.add(".log", card("New plan, 6 steps, 1 is yours"));
				stage.add(".chat", line("Now", STEPS[0].name, 0, "now"));
				await stage.wait(900);
				stage.add(".log", note("done", `Finished: ${STEPS[1].name}`));
				stage.add(".log", note("now", `Started: ${STEPS[2].name}`));
				stage.swap(".line", line("Now", STEPS[2].name, 2, "now"));
			},
		},
		{
			say: "Open it at any time to see what is done, what is next and what waits for you.",
			hold: 2000,
			play: async (stage) => {
				await stage.click("[data-id=line]");
				stage.pane(pane);
				stage.mark(".inbox", "new");
			},
		},
		{
			say: "Do your part when it suits you. The other steps carry on meanwhile.",
			hold: 1100,
			play: async (stage) => {
				await stage.click("[data-id=done]");
				stage.mark(".inbox", "new", false);
				stage.remove(".yours");
				stage.fill(".count", bar(3));
				stage.swap(".line", line("Now", STEPS[2].name, 3, "now"));
				stage.add(".log", note("you", `You did: ${STEPS[3].name}`));
			},
		},
		{
			say: "It goes on to the end, and the plan says what came out of each step.",
			hold: 2400,
			play: async (stage) => {
				await finish(stage, 4, STEPS[2].name);
				await finish(stage, 5, STEPS[4].name);
				stage.fill(".count", bar(6));
				stage.remove(".open-steps");
				stage.fill(".closed", `<h5>Done</h5>${finished()}`);
				stage.mark(".pane", "over");
				stage.add(".log", card("Finished, 6 done, 12 min"));
				stage.add(".log", said("The sign-in page is up for review."));
				stage.swap(".line", line("Done", "Add a sign-in page", 6, "done"));
			},
		},
	],
};
