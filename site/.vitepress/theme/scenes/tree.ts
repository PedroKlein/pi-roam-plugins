import { icon } from "../icons.ts";
import { asked, pi, said, tab } from "../parts.ts";
import type { Scene } from "../player.ts";
import "./tree.css";

const ROOT = ["Move the login sessions out…", "Postgres or Redis?"];
const REDIS = ["Try Redis first", "Add it to docker compose"];
const POSTGRES = ["Go with Postgres"];

const foot = (pager = ""): string =>
	`<div class="under">${icon("file")}${icon("branch")}<span>20:43</span><span class="pager">${pager}</span></div>`;

const pager = (at: number): string =>
	`<span data-id="before">${icon("right")}</span><b>${at} of 2</b><span data-id="next">${icon("right")}</span>`;

const redis = `<div class="way">${asked("Try Redis first")}${said("Done. Redis can expire keys by itself, so no clean-up is needed.")}${foot()}${asked("Add it to docker compose")}${said("Added it. The app waits until Redis answers.")}</div>`;

const postgres = `<div class="way">${asked("Go with Postgres")}${said("Done. The migration adds a <code>sessions</code> table with the person, the token and when it expires.")}${foot()}</div>`;

const line = (text: string, look: string, pill = ""): string =>
	`<div class="t ${look}"><i></i><span>${text}</span>${pill === "" ? "" : `<em>${pill}</em>`}</div>`;

/** The other branch stands on a lane to the right, and the way to here comes after it, as in the plugin. */
const tree = (counts: string, here: readonly string[], other: readonly string[] = []): string => {
	const way = here.map((text, index) => {
		const isHere = index === here.length - 1;
		return line(text, isHere ? "here" : "", isHere && text !== "New branch" ? "You are here" : "");
	});
	return `<div class="find">Search every branch</div><p class="counts">${counts}</p><div class="rows">${ROOT.map((text) => line(text, "")).join("")}${other.map((text, index) => line(text, index === 0 ? "apart first" : "apart")).join("")}${way.join("")}</div>`;
};

const item = (name: "pencil" | "branch" | "arrow", text: string, hint: string, id = ""): string =>
	`<div data-id="${id}">${icon(name)}<span>${text}<small>${hint}</small></span></div>`;

export const scene: Scene = {
	start: pi({
		place: "Shop",
		sessions: [{ title: "Login sessions", isOpen: true }],
		tabs: tab("Chat", { isOpen: true }) + tab(`${icon("branch")}Tree`, { id: "tree" }),
		main: `${asked("Postgres or Redis?")}${said("Postgres is there already. Redis is faster, and one more thing to run.")}${foot()}${redis}`,
	}),
	still: 3,
	beats: [
		{
			say: "You chose Redis, and now wish you had gone the other way.",
			hold: 700,
			play: async (stage) => {
				await stage.wait(900);
				await stage.click("[data-id=tree]");
				stage.pane(tree("4 messages, 1 branch", REDIS));
			},
		},
		{
			say: "Go back to the message where it turned.",
			hold: 1000,
			play: async (stage) => {
				await stage.click(".t:nth-child(3)");
				stage.add(
					".rows",
					`<div class="menu">${item("pencil", "Edit and send again", "Puts it in your message box, on a new branch.", "edit")}${item("branch", "Continue after its answer", "Your next message starts a branch there.")}${item("arrow", "Open as a new session", "Copies the chat up to here.")}</div>`,
				);
				await stage.wait(700);
				await stage.click("[data-id=edit]");
				stage.mark(".pane", "away");
				stage.fill(".pane > div", tree("4 messages, 1 branch", ["New branch"], REDIS));
				stage.remove(".way");
				stage.fill(".composer > span", "Try Redis first");
				stage.mark(".composer > span", "typed");
				stage
					.find(".composer")
					.insertAdjacentHTML(
						"beforebegin",
						`<div class="newb in">${icon("branch")}<span>New branch after <b>Postgres or Redis?</b> Your files stay as they are now.</span></div>`,
					);
			},
		},
		{
			say: "Ask differently, and the conversation goes on from there.",
			hold: 1000,
			play: async (stage) => {
				await stage.type(".composer > span", "Go with Postgres");
				await stage.click(".composer > .i:last-child");
				stage.remove(".newb");
				stage.fill(".composer > span", "Message Pi…");
				stage.mark(".composer > span", "typed", false);
				stage.add(".log", postgres);
				stage.fill(".pager", pager(2));
				stage.fill(".pane > div", tree("5 messages, 2 branches", POSTGRES, REDIS));
			},
		},
		{
			say: "Both ways stay. Switch between them whenever you like.",
			hold: 2400,
			play: async (stage) => {
				stage.mark(".pane", "away", false);
				await stage.click("[data-id=before]");
				stage.swap(".way", redis);
				stage.fill(".pager", pager(1));
				stage.fill(".pane > div", tree("5 messages, 2 branches", REDIS, POSTGRES));
				await stage.wait(1100);
				await stage.click("[data-id=next]");
				stage.swap(".way", postgres);
				stage.fill(".pager", pager(2));
				stage.fill(".pane > div", tree("5 messages, 2 branches", POSTGRES, REDIS));
			},
		},
	],
};
