import "./titles.css";
import { icon } from "../icons.ts";
import { asked, pi, type Session, said, tab, working } from "../parts.ts";
import type { Scene, Stage } from "../player.ts";

const CHECKOUT = "hey, can you look at why the checkout page charges people twice when they press pay two times?";
const SEARCH = "hey, can you look at the search, it takes forever on my phone";

const CDN = { title: "Move images to the CDN", at: "2d" };
const MAILS = { title: "Translate the order mails", at: "3d" };

const session = (title: string, main: string, older: readonly Session[]): string =>
	pi({
		place: "Storefront",
		sessions: [{ title, isOpen: true, id: "open" }, ...older],
		tabs: `<span class="crumb">${icon("list")}Storefront /</span>${tab("Chat", { isOpen: true })}`,
		bar: `<span class="name">${icon("msg")}<b data-id="bar">${title}</b></span>`,
		main,
	});

const rename = (stage: Stage, title: string): void => {
	const named = `<span class="new">${title}</span>`;
	stage.fill("[data-id=open] b", named);
	stage.fill("[data-id=bar]", named);
	stage.mark("[data-id=open]", "glow");
	stage.mark("[data-id=bar]", "glow");
};

export const scene: Scene = {
	start: session(CHECKOUT, asked(CHECKOUT), [CDN, MAILS]),
	still: 1,
	beats: [
		{
			say: "Pi names a session by your first message, and that is hard to find again.",
			hold: 1500,
			play: async (stage) => {
				stage.add(".log", working);
				await stage.wait(1300);
			},
		},
		{
			say: "A moment later it has a short title, in the sidebar and above the chat.",
			hold: 2000,
			play: async (stage) => {
				rename(stage, "Fix double charge at checkout");
				await stage.wait(900);
				stage.swap(
					".w",
					said(
						"The pay button sends two requests, and the payment client retries both. I would add one key per checkout.",
					),
				);
			},
		},
		{
			say: "Start the next one the way you talk.",
			hold: 1100,
			play: async (stage) => {
				stage.swap(
					".app",
					session(SEARCH, asked(SEARCH) + working, [{ title: "Fix double charge at checkout" }, CDN, MAILS]),
				);
				await stage.wait(900);
			},
		},
		{
			say: "It gets a title too, so you can tell your sessions apart.",
			hold: 2400,
			play: async (stage) => {
				rename(stage, "Speed up search on phones");
				await stage.wait(900);
				stage.swap(".w", said("Each letter you type starts a new search. I would wait until you stop typing."));
			},
		},
	],
};
