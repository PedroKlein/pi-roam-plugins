import { icon } from "../icons.ts";
import { asked, button, cardHead, pi, said, working } from "../parts.ts";
import type { Scene } from "../player.ts";

export const scene: Scene = {
	start: pi({
		place: "Storefront",
		sessions: [{ title: "Sign-in page", isOpen: true, isWorking: true }],
		main: asked("Add a sign-in page to the shop."),
	}),
	still: 1,
	beats: [
		{
			say: "You ask for something.",
			play: async (stage) => {
				stage.add(".log", working);
				await stage.wait(900);
				stage.remove(".w");
			},
		},
		{
			say: "The agent asks with a form, and goes on with the tests meanwhile.",
			play: async (stage) => {
				stage.add(
					".log",
					`<div class="card ask">${cardHead("msg", "Question", "Waiting for an answer")}<h4>Where should login sessions live?</h4><p>Until you answer: I write the tests</p><div class="opt" data-id="pg"><i></i><div><b>Postgres</b> <em>Recommended</em><small>One more table in the database you already run.</small></div>${icon("info")}</div><div class="opt"><i></i><div><b>Redis</b><small>Fastest, and one more service to run, back up and pay for.</small></div><span data-id="info">${icon("info")}</span></div><div class="act">${button("Let the agent decide", "text")}<span></span>${button("Send answers", "main", "send")}</div></div>`,
				);
				stage.mark(".inbox", "new");
				await stage.wait(1500);
			},
		},
		{
			say: "Not sure what an option means? Have it explained, in private.",
			hold: 1900,
			play: async (stage) => {
				await stage.click("[data-id=info]");
				stage.mark(".pane", "open");
				stage.fill(
					".pane",
					`<div class="in"><h4>Redis</h4><p>Redis keeps data in memory, which makes it very fast. It is one more service to run, and it needs its own backup.</p><small>${icon("lock")}Only you see this. It never enters the conversation.</small></div>`,
				);
			},
		},
		{
			say: "Pick one, and the agent goes on with your answer.",
			hold: 2400,
			play: async (stage) => {
				await stage.click("[data-id=pg]");
				stage.mark("[data-id=pg]", "on");
				await stage.wait(500);
				await stage.click("[data-id=send]");
				stage.mark(".pane", "open", false);
				stage.swap(
					".card",
					`<div class="card done">${cardHead("msg", "You answered")}<p><b>Store:</b> Postgres</p></div>`,
				);
				stage.mark(".inbox", "new", false);
				stage.add(".log", said("Thanks. Sessions go to Postgres, and I add the smoke test to the deploy."));
			},
		},
	],
};
