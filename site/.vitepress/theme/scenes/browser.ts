import "./browser.css";
import { icon } from "../icons.ts";
import { asked, button, cardHead, done, pi, ran, said, tab, working } from "../parts.ts";
import type { Scene, Stage } from "../player.ts";

const shop = (content: string): string =>
	`<div class="shop"><nav><b>Northwind</b>Orders<span>Products</span><span>Customers</span></nav>${content}</div>`;

const signIn = shop(
	`<form><h4>Sign in</h4><label>E-mail<span>ana@northwind.example</span></label><label>Code from your phone<span class="code"></span></label><div class="go" data-id="in">Sign in</div></form>`,
);

const orders = shop(
	`<section><h4>Orders</h4><table><tr><th>Order</th><th>Customer</th><th>Total</th></tr>${[
		["1042", "Grace Hill", "€ 84.00"],
		["1041", "Omar Reyes", "€ 19.50"],
		["1040", "Li Wei", "€ 212.90"],
	]
		.map((cells) => `<tr>${cells.map((cell) => `<td>${cell}</td>`).join("")}</tr>`)
		.join("")}</table></section>`,
);

const arrow = (side: string): string => `<span class="${side}">${icon("right")}</span>`;

const reload =
	'<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M19 12a7 7 0 1 1-2-5l2 2M19 4v5h-5"/></svg>';

const status = (who: string, text: string, action: string): string =>
	`<i class="${who}"></i><span>${text}</span>${action}`;

const step = (text: string): string => `<div class="stp">${icon("arrow")}${text}</div>`;

const browser = `<div class="bar">${arrow("back")}${arrow("next")}${reload}<span class="adr">shop.localhost/sign-in</span></div>
<div class="page">${signIn}</div>
<div class="sta">${status("agent", "The agent is using the browser", button("Take control"))}</div>
<div class="low"><small>Steps</small>${step("Opened Sign in")}</div>`;

const release = (stage: Stage): void => {
	stage.mark(".pane", "mine", false);
	stage.fill(".sta", status("agent", "The agent is using the browser", button("Take control")));
	stage.fill(".low", `<small>Steps</small>${step("Opened Sign in")}`);
};

export const scene: Scene = {
	start: pi({
		place: "Storefront",
		sessions: [{ title: "Order page", isOpen: true, isWorking: true }],
		tabs: `${tab("Chat", { isOpen: true })}${tab(`${icon("globe")}Browser`)}`,
		main: asked("Export last month's orders."),
	}),
	still: 1,
	beats: [
		{
			say: "The agent has a browser of its own, and you can watch what it does.",
			play: async (stage) => {
				stage.add(".log", working);
				await stage.wait(700);
				stage.pane(browser);
				await stage.wait(900);
			},
		},
		{
			say: "The shop wants a code from your phone. Instead of giving up, the agent asks you.",
			hold: 1700,
			play: async (stage) => {
				stage.swap(".w", ran("Ran a script · 1 step"));
				stage.add(
					".log",
					`<div class="card need">${cardHead("globe", "Browser", "Waiting for an answer")}<h4>The browser needs you</h4><p>Sign in to Northwind with the code from your phone, then hand back. I go on with the export.</p><div class="act">${button("Take control", "main", "take")}${button("Can’t do this now")}</div></div>`,
				);
				stage.fill(".sta", status("need", "The browser needs you", button("Take control")));
				stage.mark(".inbox", "new");
				await stage.wait(500);
			},
		},
		{
			say: "Take control of the same page and sign in. The agent waits meanwhile.",
			hold: 700,
			play: async (stage) => {
				await stage.click("[data-id=take]");
				stage.mark(".pane", "mine");
				stage.fill(".need .act", button("Open the Browser pane", "main"));
				stage.fill(
					".sta",
					status("you", "You have control. The agent is waiting.", button("Hand back", "main", "back")),
				);
				stage.fill(".low", '<label>Note for the agent<span class="txt"></span></label>');
				await stage.point(".code");
				await stage.type(".code", "402 918");
				await stage.click("[data-id=in]");
				stage.fill(".page", orders);
				stage.fill(".adr", "shop.localhost/orders");
			},
		},
		{
			say: "Hand back with a note, and the agent goes on where it was stuck.",
			hold: 2400,
			play: async (stage) => {
				await stage.type(".low .txt", "Signed in, lasts an hour");
				await stage.click("[data-id=back]");
				release(stage);
				stage.mark(".inbox", "new", false);
				stage.swap(
					".need",
					`<div class="card">${done("You handed the browser back")}<p>Signed in, lasts an hour</p></div>`,
				);
				await stage.wait(500);
				stage.add(".log", said("Thanks, I am in. The export is running."));
				stage.add(".low", step("Opened Orders"));
			},
		},
	],
};
