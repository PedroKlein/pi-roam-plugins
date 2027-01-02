import "./repos.css";
import { type Icon, icon } from "../icons.ts";
import { asked, button, pi, said, tab, working } from "../parts.ts";
import type { Scene } from "../player.ts";

const warning =
	'<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4 2.5 20h19zM12 10v5m0 2v.5"/></svg>';

const shop = (main: string, isPage: boolean): string => {
	const html = pi({
		place: "Shop",
		sessions: [{ title: "Cart limit", isOpen: !isPage }],
		tabs: `<span class="crumb">${icon("list")}Shop / <b>${isPage ? "Repos" : "Cart limit"}</b></span>${isPage ? "" : tab("Chat", { isOpen: true })}`,
		main,
		hasComposer: !isPage,
	}).replace(
		'<div class="s',
		`<div class="n sub${isPage ? " on" : ""}" data-id="repos">${icon("branch")}Repos</div><div class="s`,
	);

	return `<div class="view${isPage ? " page" : ""}">${html}</div>`;
};

const line = (name: Icon, text: string, below = ""): string =>
	`<div class="line">${icon(name)}<div>${text}<small>${below}</small></div></div>`;

const page = `<h3>Repos</h3><p>In Shop</p><div class="reads">
<div class="rw top"><b>What your repos read</b><a>${icon("plus")}Add</a></div>
<div class="rw"><b>shop</b>reads lib${icon("down")}</div>
<div class="lib"><div><b>acme/lib</b> <span class="ver">v1.2.0</span><small>The cart. Read it before you change checkout.</small></div>
<p class="kept tint">A cart holds 50 lines at most. It refuses more without an error. <small class="by">Pi, December 27</small></p></div>
<div class="rw"><b>storefront</b>reads design-system${icon("right")}</div>
<div class="rw"><b>warehouse</b>reads lib${icon("right")}</div></div>`;

export const scene: Scene = {
	start: shop(asked("How many lines can a cart hold? Check the library's code."), false),
	still: 2,
	beats: [
		{
			say: "The answer is in a library, not in your own code.",
			play: async (stage) => {
				stage.add(".log", working);
				await stage.wait(900);
			},
		},
		{
			say: "The agent gets the library at the version you use, and reads its real code.",
			play: async (stage) => {
				stage.remove(".w");
				stage.add(
					".log",
					line(
						"plus",
						"Added <b>acme/lib</b>, version v1.2.0, to what <b>acme/shop</b> reads",
						"The cart. Read it before you change checkout.",
					),
				);
				await stage.wait(800);
				stage.add(".log", line("search", "Searched <b>acme/lib</b> for “LIMIT”"));
				await stage.wait(700);
			},
		},
		{
			say: "You get a checked answer, and what it found is saved as a note.",
			hold: 1400,
			play: async (stage) => {
				stage.add(
					".log",
					line(
						"pencil",
						"Saved a note on <b>acme/lib</b>",
						"A cart holds 50 lines at most. It refuses more without an error.",
					),
				);
				await stage.wait(800);
				stage.add(
					".log",
					said("50 lines. The limit sits in the cart library, so the shop can't raise it by itself."),
				);
			},
		},
		{
			say: "The note stays with your repo. The next session there can read it.",
			hold: 1500,
			play: async (stage) => {
				await stage.click("[data-id=repos]");
				stage.swap(".view", shop(page, true));
				await stage.wait(600);
			},
		},
		{
			say: "Once you upgrade the library, one click moves the agents along.",
			hold: 2400,
			play: async (stage) => {
				stage.add(
					".lib",
					`<div class="old">${warning}shop now uses 1.3.0. ${button("Read 1.3.0 instead", "plain", "newer")}</div>`,
				);
				await stage.wait(900);
				await stage.click("[data-id=newer]");
				stage.remove(".old");
				stage.fill(".ver", "v1.3.0");
				stage.mark(".ver", "tint");
				stage.fill(".by", "Pi, December 27, at v1.2.0");
			},
		},
	],
};
