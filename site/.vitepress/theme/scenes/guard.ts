import { asked, button, cardHead, pi, ran, said, working } from "../parts.ts";
import type { Scene } from "../player.ts";

export const scene: Scene = {
	start: pi({
		place: "payments-api",
		sessions: [{ title: "Refund endpoint", isOpen: true, isWorking: true }],
		main:
			asked("Rebase the refunds branch on main and push it, then clear out the old test data.") +
			ran("Ran a command · 1 step"),
	}),
	still: 1,
	beats: [
		{
			say: "The agent cleans up, as you asked.",
			play: async (stage) => {
				stage.add(".log", working);
				await stage.wait(900);
			},
		},
		{
			say: "It is about to delete a folder. The command waits for you.",
			play: async (stage) => {
				stage.remove(".w");
				stage.add(
					".log",
					`<div class="card">${cardHead("shield", "Guard", "Waiting for an Editor")}<h4>Recursive delete</h4><p>Deletes the folder and everything in it, without the Trash.</p><pre><mark>rm -rf fixtures</mark></pre><p>Runs in /tmp/payments-api</p><div class="act">${button("Deny", "text", "deny")}<span></span>${button("Allow in this session", "outlined")}${button("Allow once", "main")}</div></div>`,
				);
				stage.mark(".inbox", "new");
				await stage.wait(1800);
			},
		},
		{
			say: "Deny it, and say what to do instead.",
			play: async (stage) => {
				await stage.click("[data-id=deny]");
				stage.fill(
					".act",
					`<label class="fld">What should it do instead?<span class="txt"></span></label>${button("Deny", "main", "d2")}`,
				);
				await stage.type(".txt", "Keep the refund fixtures, the tests read them.");
			},
		},
		{
			say: "Nothing was deleted, and the agent knows why.",
			hold: 2400,
			play: async (stage) => {
				await stage.click("[data-id=d2]");
				stage.swap(
					".card",
					`<div class="card done">${cardHead("shield", "Guard")}<p>Denied: Keep the refund fixtures, the tests read them.</p></div>`,
				);
				stage.mark(".inbox", "new", false);
				stage.add(".log", said("I left the old data where it is."));
			},
		},
	],
};
