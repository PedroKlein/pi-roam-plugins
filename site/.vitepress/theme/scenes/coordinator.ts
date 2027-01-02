import "./coordinator.css";
import { icon } from "../icons.ts";
import { asked, button, cardHead, dots, pi, said, tab, working } from "../parts.ts";
import type { Scene, Stage } from "../player.ts";

interface Thread {
	readonly name: string;
	readonly where: string;
}

const ENDPOINT: Thread = { name: "Refund endpoint", where: "orders-api, feat/refund-endpoint" };
const PAGE: Thread = { name: "Refunds in the order page", where: "storefront, feat/refunds-page" };
const MAIL: Thread = { name: "Send refund mails once", where: "mailer, fix/one-refund-mail" };

const svg = (paths: string): string => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${paths}</svg>`;

const tree = svg(
	'<circle cx="12" cy="5" r="2.5"/><circle cx="5" cy="19" r="2.5"/><circle cx="19" cy="19" r="2.5"/><path d="M12 7.5V12M5 16.5V12h14v4.5"/>',
);

const split = svg('<path d="M12 21v-7L5 6m0 6V5h7M14 11l5-6m-6 0h6v6"/>');

const list = (name: string, mark: string, threads: readonly Thread[], more = ""): string =>
	`<section class="${name.split(" ")[0]}"><h5>${name} <i>${threads.length}</i></h5>${threads
		.map(
			(each) =>
				`<div class="th">${mark}<div><b>${each.name}</b><small>${each.where}</small></div><em>now</em></div>`,
		)
		.join("")}${more}</section>`;

const busy = (...threads: readonly Thread[]): string => list("Working", dots, threads);
const finished = list("Done", `<span class="fin">${icon("check")}</span>`, [ENDPOINT]);

const question = `<div class="card in">${cardHead("msg", "Question", "Waiting for an answer")}<h4>Show the reason for a refund to the customer?</h4><div class="opt" data-id="short"><i></i><div>Only the amount and date</div></div><div class="opt"><i></i><div>Also the reason</div></div><div class="act"><span></span>${button("Send answer", "main", "send")}</div></div>`;

const report = (from: string, text: string, state = ""): string =>
	`<div class="rep"><small>${icon("msg")}${from}</small><p>${text}</p><div>${state}<a>Open the thread</a></div></div>`;

const inSidebar = (stage: Stage, { name }: Thread): void => {
	stage
		.find("[data-id=co]")
		.insertAdjacentHTML("afterend", `<div class="s in"><b>${name}</b><span>${dots}</span></div>`);
};

export const scene: Scene = {
	start: pi({
		place: "New checkout",
		sessions: [{ title: `${tree}Coordinator`, isOpen: true, id: "co" }],
		tabs: `${tab("Chat", { isOpen: true })}${tab(`${split}Threads`)}`,
		main: asked("Customers should see their refund in the order page, and get one mail about it, not two."),
	}),
	still: 3,
	beats: [
		{
			say: "One change needs work in three repos. You ask for it in one chat.",
			play: async (stage) => {
				stage.add(".log", working);
				await stage.wait(1100);
			},
		},
		{
			say: "It gives the first part a thread of its own, and the result comes back to you.",
			play: async (stage) => {
				stage.remove(".w");
				stage.add(
					".log",
					said(
						"The order page and the mails both need refunds from orders-api, so I started a thread for the endpoint first.",
					),
				);
				stage.pane(`<div class="threads">${busy(ENDPOINT)}</div>`);
				inSidebar(stage, ENDPOINT);
				await stage.wait(1700);
				stage.fill(".threads", finished);
				stage.fill(".s:not(.on) span", "now");
				stage.add(
					".log",
					report(
						ENDPOINT.name,
						"The endpoint answers with the amount in cents and the date. All tests pass, on branch <code>feat/refund-endpoint</code>.",
					),
				);
				await stage.wait(500);
			},
		},
		{
			say: "Now the other two can start, and they work side by side.",
			play: async (stage) => {
				stage.add(
					".log",
					said("The endpoint is ready, so I started the order page in storefront and the double mail in mailer."),
				);
				stage.fill(".threads", busy(PAGE, MAIL) + finished);
				inSidebar(stage, MAIL);
				inSidebar(stage, PAGE);
				await stage.wait(900);
			},
		},
		{
			say: "When a thread has a question, you find it here and don't have to go looking.",
			hold: 1600,
			play: async (stage) => {
				stage.mark(".inbox", "new");
				stage.fill(
					".threads",
					list(
						"Needs attention",
						'<span class="wait"></span>',
						[{ ...PAGE, where: "Asks: Show the reason for a refund…" }],
						question,
					) +
						busy(MAIL) +
						finished,
				);
				await stage.wait(700);
			},
		},
		{
			say: "You answer, and the order page goes on.",
			hold: 2400,
			play: async (stage) => {
				await stage.click("[data-id=short]");
				stage.mark("[data-id=short]", "on");
				await stage.click("[data-id=send]");
				stage.mark(".inbox", "new", false);
				stage.fill(".threads", busy(PAGE, MAIL) + finished);
			},
		},
	],
};
