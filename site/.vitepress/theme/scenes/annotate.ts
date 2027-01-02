import { asked, button, pi, said } from "../parts.ts";
import type { Scene, Stage } from "../player.ts";
import "./annotate.css";

const KINDS = ["Comment", "Replace", "Remove", "Question"] as const;
type Kind = (typeof KINDS)[number];

interface Note {
	readonly words: string;
	readonly kind: Kind;
	readonly text: string;
	readonly id: string;
}

const BATCH: Note = { words: "in batches of 50 teams", kind: "Replace", text: "in batches of 10 teams", id: "batch" };
const MORE: readonly Note[] = [
	{
		words: "delete the old sign-in and its table",
		kind: "Comment",
		text: "Not before March, support still uses it",
		id: "old",
	},
	{ words: "more than 2%", kind: "Question", text: "2% of what?", id: "drop" },
	{ words: "and nobody has to do anything", kind: "Remove", text: "and nobody has to do anything", id: "nobody" },
];
const NOTES = [BATCH, ...MORE];

const words = ({ words: text, id }: Note): string => `<span class="sel" data-id="${id}">${text}</span>`;

const [OLD, DROP, NOBODY] = MORE.map(words);

const plan = `<div class="it plan"><ul><li><b>Week one:</b> turn it on for 50 teams and count daily sign-ins.</li><li class="two"><b>Week two:</b> everyone else, ${words(BATCH)}.</li><li><b>Week three:</b> ${OLD}.</li></ul><p>If sign-ins drop by ${DROP}, the switch goes back ${NOBODY}.</p></div>`;

const sent = ({ kind, text }: Note): string => {
	switch (kind) {
		case "Replace":
			return `Replace with: ${text}`;
		case "Remove":
			return "Remove this.";
		default:
			return `${kind}: ${text}`;
	}
};

const keep = (stage: Stage, note: Note): void => {
	stage.mark(`[data-id=${note.id}]`, note.kind);
	stage.add(".composer > span", `<span class="chip ${note.kind}"><b>${note.kind}</b><i>${note.text}</i> ×</span>`);
};

export const scene: Scene = {
	start: pi({
		place: "Storefront",
		sessions: [{ title: "Sign-in rollout", isOpen: true }],
		main: asked("Plan the rollout of the new sign-in.") + plan,
	}),
	still: 2,
	beats: [
		{
			say: "The plan is nearly right. Mark the words you want to change.",
			hold: 700,
			play: async (stage) => {
				await stage.wait(700);
				await stage.point("[data-id=batch]");
				stage.mark("[data-id=batch]", "on");
				await stage.wait(600);
				stage.add(
					".two",
					`<div class="bar">${KINDS.map((kind) => `<span class="${kind}" data-id="${kind}"><i></i>${kind}</span>`).join("")}</div>`,
				);
			},
		},
		{
			say: "Say what should be there instead, right where you read it.",
			hold: 500,
			play: async (stage) => {
				await stage.click("[data-id=Replace]");
				stage.remove(".bar");
				stage.mark("[data-id=batch]", "on", false);
				stage.mark("[data-id=batch]", "Replace");
				stage.add(
					".two",
					`<div class="editor-card"><div class="kinds">${KINDS.map((kind) => `<span class="${kind === "Replace" ? kind : ""}">${kind}</span>`).join("")}</div><q>${BATCH.words}</q><span class="txt"></span><div class="act"><small>Click away to keep it</small><span></span>${button("Cancel", "text")}${button("Save", "main", "save")}</div></div>`,
				);
				await stage.type(".txt", BATCH.text);
				await stage.click("[data-id=save]");
				stage.remove(".editor-card");
				stage.fill(".composer > span", "");
				keep(stage, BATCH);
			},
		},
		{
			say: "Comment, ask or remove the same way. Your notes wait in the message box.",
			hold: 1000,
			play: async (stage) => {
				for (const note of MORE) {
					await stage.point(`[data-id=${note.id}]`);
					keep(stage, note);
					await stage.wait(250);
				}
			},
		},
		{
			say: "They go in one message, so the agent knows exactly which words you mean.",
			hold: 2400,
			play: async (stage) => {
				await stage.click(".composer > .i:last-child");
				stage.fill(".composer > span", "Message Pi…");
				for (const note of NOTES) {
					stage.mark(`[data-id=${note.id}]`, note.kind, false);
				}
				stage.add(
					".log",
					`<div class="me notes">${NOTES.map((note) => `<q>${note.words}</q>${sent(note)}`).join("")}</div>`,
				);
				await stage.wait(900);
				stage.add(".log", said("Understood. Ten teams at a time, and the old sign-in stays until March."));
			},
		},
	],
};
