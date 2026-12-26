import { it } from "node:test";
import { homeWith, PHONE, type Stage, stage, WINDOW } from "./stage.ts";

const ANSWER = `Here is how I would move everyone to the new sign-in.

- **Week one:** turn it on for 50 teams and count daily sign-ins.
- **Week two:** everyone else, in batches of 50 teams.
- **Week three:** delete the old sign-in and its table.

If sign-ins drop by more than 2%, the switch goes back and nobody has to do anything.

\`\`\`sh
rollout --feature sign-in --teams 50
\`\`\``;

const LAST = "Understood. Ten teams at a time, and the old sign-in stays until March.";

async function answered(at: Stage): Promise<void> {
	const { session, open } = await homeWith(at, "Storefront", [ANSWER, LAST]);
	await open(await session("Sign-in rollout"));
	await at.say("Plan the rollout of the new sign-in.", "--teams 50");
	await at.browser.wait(`document.querySelector("[data-transcript-answer-foot]")`);
}

async function note(at: Stage, words: string, ask: string, text?: string): Promise<void> {
	await select(at, words);
	await at.press(`[data-annotate-ask="${ask}"]`);

	if (text !== undefined) {
		await at.type("[data-annotate-editor] textarea", text);
	}

	await at.press("[data-annotate-save]");
	await at.browser.wait(`!document.querySelector("[data-annotate-editor]")`);
}

it("notes on an answer, sent together", async (t) => {
	const at = await stage(t, "annotate");
	const { browser, shot, press, type, reads } = at;
	await answered(at);
	await select(at, "in batches of 50 teams");
	await browser.wait(`document.querySelector("[data-annotate-bar]")`);
	await shot("select");
	await press('[data-annotate-ask="replace"]');
	await type("[data-annotate-editor] textarea", "in batches of 10 teams");
	await shot("write");
	await press("[data-annotate-save]");
	await note(at, "delete the old sign-in and its table", "comment", "Not before March, support still uses it");
	await note(at, "more than 2%", "question", "2% of what?");
	await note(at, "and nobody has to do anything", "remove");
	await browser.wait(`document.querySelector('[data-annotate-notes="4"]')`);
	await shot("notes");
	await browser.click('button[aria-label="Send"]');
	await reads(LAST);
	await shot("sent");
});

it("Pinpoint", async (t) => {
	const at = await stage(t, "annotate", { viewport: { ...WINDOW, height: 700 } });
	const { browser, shot, press } = at;
	await answered(at);
	await press('[data-annotate-pinpoint="off"]');
	const { x, y, width, height } = await browser.box('[data-transcript-answer="final"] li:nth-child(2)');
	await browser.call("Input.dispatchMouseEvent", { type: "mouseMoved", x: x + width / 2, y: y + height / 2 });
	await shot("pinpoint");
});

it("a note on a phone", async (t) => {
	const at = await stage(t, "annotate");
	await answered(at);
	await at.size(PHONE);
	await at.press('[data-annotate-pinpoint="off"]');
	await at.press('[data-transcript-answer="final"] li:nth-child(1)');
	await at.type("[data-annotate-editor] textarea", "Start with 10");
	await at.shot("phone");
});

/** Selects `words` of the answer with the pointer, as a person's drag ends a selection. */
async function select({ browser }: Stage, words: string): Promise<void> {
	await browser.evaluate(`(() => {
		const answer = document.querySelector('[data-transcript-answer="final"] [data-transcript-markdown]');
		const walker = document.createTreeWalker(answer, NodeFilter.SHOW_TEXT);
		const nodes = [];
		for (let node = walker.nextNode(); node; node = walker.nextNode()) nodes.push(node);
		const at = nodes.map((node) => node.data).join("").indexOf(${JSON.stringify(words)});
		if (at < 0) throw new Error(${JSON.stringify(`"${words}" isn't in the answer`)});
		const spot = (offset) => {
			for (const node of nodes) {
				if (offset <= node.length) return [node, offset];
				offset -= node.length;
			}
		};
		const range = document.createRange();
		range.setStart(...spot(at + 1));
		range.setStart(range.startContainer, range.startOffset - 1);
		range.setEnd(...spot(at + ${String(words.length)}));
		const parent = range.endContainer.parentElement;
		parent.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));
		getSelection().removeAllRanges();
		getSelection().addRange(range);
		parent.dispatchEvent(new PointerEvent("pointerup", { bubbles: true }));
	})()`);
}
