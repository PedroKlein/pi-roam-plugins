import "./gateway.css";
import { asked, pi, said, working } from "../parts.ts";
import type { Scene, Stage } from "../player.ts";

const provider = (at: number, name: string, model: string, id: string): string =>
	`<div class="prov" data-id="${id}"><small>${String(at)}</small><b>${name}</b><small>${model}</small><em>Ready</em></div>`;

const other = (alias: string, model: string): string =>
	`<div class="alias last"><b>${alias}</b><span>${model} <small>on Bedrock</small></span><i class="up"></i><i></i></div>`;

const network =
	'<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 3h6v6H9zM3 15h6v6H3zM15 15h6v6h-6zM12 9v3M6 15v-3h12v3"/></svg>';

const page = `<h4>Model gateway</h4><p class="sum">Every provider is available.</p>
<div class="alias"><b>heavy-1</b><span data-id="now">Large 4 <small>on Work</small></span><i data-id="p1"></i><i data-id="p2"></i><i></i></div>
${provider(1, "Work", "Large 4", "work")}${provider(2, "Bedrock", "Large 4 (EU)", "bedrock")}${provider(3, "Personal", "Large 4", "personal")}
${other("medium-1", "Medium 4")}${other("light-1", "Small 4")}${other("light-2", "Small 4")}`;

const answers = (stage: Stage, id: string, pill: string): void => {
	stage.mark(`[data-id=${id}]`, "up");
	stage.fill(`[data-id=${id}] em`, "Answering");
	stage.mark(`[data-id=${pill}]`, "up");
};

export const scene: Scene = {
	start: pi({
		place: "Storefront",
		sessions: [{ title: "Failed orders", isOpen: true, isWorking: true }],
		main: asked("Why did the last three orders fail?"),
	})
		.replace(
			'</div><div class="pane"></div>',
			`<div class="model"><b>heavy-1 (Large 4)</b> (Model gateway)</div></div><div class="pane open"><div>${page}</div></div>`,
		)
		.replace('<div class="s on"', `<div class="n sub">${network}Model gateway</div><div class="s on"`),
	still: 2,
	beats: [
		{
			say: "The session runs on heavy-1. Your work subscription answers first.",
			play: async (stage) => {
				await stage.wait(600);
				stage.add(".log", working);
				answers(stage, "work", "p1");
				await stage.wait(1400);
			},
		},
		{
			say: "Work hits its limit, so it rests until the limit resets.",
			play: async (stage) => {
				stage.mark("[data-id=work]", "up", false);
				stage.mark("[data-id=work]", "rest");
				stage.fill("[data-id=work] em", "Resting until 3:18 PM");
				stage.mark("[data-id=p1]", "up", false);
				stage.mark("[data-id=p1]", "rest");
				await stage.wait(1300);
			},
		},
		{
			say: "The same message goes on to the next provider. You do nothing.",
			hold: 1200,
			play: async (stage) => {
				answers(stage, "bedrock", "p2");
				stage.fill("[data-id=now]", "Large 4 (EU) <small>on Bedrock</small>");
				stage.fill(".sum", "Work is resting until 3:18 PM. Everything still has an answer.");
				await stage.wait(1200);
			},
		},
		{
			say: "You get your answer, and the session never stopped.",
			hold: 2400,
			play: async (stage) => {
				stage.swap(
					".w",
					said(
						"The payment form sends the price in euros, and <code>orders-api</code> expects cents. I fixed the form.",
					),
				);
				stage.fill(".s.on span", "now");
				await stage.wait(600);
			},
		},
	],
};
