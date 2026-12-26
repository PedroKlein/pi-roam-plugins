import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";
import { componentPage } from "@earendil-works/pi-roam/v1/testing/component";
import { type Picked, rangesOf, watchPassages } from "../src/passages.ts";

const TRANSCRIPT = `
<div data-attach-drop="">
	<div data-row-key="r1" data-scroll-anchor="a1">
		<article data-transcript-answer="final"><div data-transcript-markdown=""><p>Roll out to <b>50 teams</b> first.</p><p>Count daily sign-ins.</p></div></article>
	</div>
	<div data-row-key="r2">
		<div data-transcript-user="own"><p id="mine">Keep the old API for now.</p><time>10:02</time></div>
	</div>
	<div data-row-key="r3">
		<div data-transcript-user="person"><span data-transcript-sender="person">Anna</span><p id="anna">Ship it on Friday.</p></div>
	</div>
	<div data-row-key="r4"><div data-transcript-steps=""><p id="tool">ran ls</p></div></div>
</div>`;

let scope: HTMLElement;
let picked: Picked[];
let stop: () => void;

beforeEach(async () => {
	await componentPage();
	document.body.innerHTML = TRANSCRIPT;
	scope = find("[data-attach-drop]") as HTMLElement;
	picked = [];
	stop = watchPassages(scope, (pick) => picked.push(pick));
});

afterEach(() => {
	stop();
});

/** The element `selector` names on the page; fails the case without one. */
function find(selector: string): Element {
	const element = document.querySelector(selector);
	assert.ok(element !== null, selector);

	return element;
}

/** Selects `text` inside `element` with the mouse, as a person drags over it. */
function drag(element: Element, text: string) {
	const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
	const nodes: Text[] = [];
	for (let node = walker.nextNode(); node !== null; node = walker.nextNode()) {
		nodes.push(node as Text);
	}

	const whole = nodes.map((node) => node.data).join("");
	const from = whole.indexOf(text);
	const to = from + text.length;
	const range = document.createRange();
	let offset = 0;
	for (const node of nodes) {
		const end = offset + node.data.length;
		if (from >= offset && from <= end) {
			range.setStart(node, from - offset);
		}

		if (to >= offset && to <= end) {
			range.setEnd(node, to - offset);
			break;
		}

		offset = end;
	}

	element.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));
	const selection = document.getSelection();
	assert.ok(selection !== null);
	selection.removeAllRanges();
	selection.addRange(range);
	element.dispatchEvent(new PointerEvent("pointerup", { bubbles: true }));
}

describe("picking a passage", () => {
	it("picks a passage of the agent's answer, across inline markup", () => {
		drag(find("[data-transcript-markdown]"), "out to 50 teams");
		assert.equal(picked.length, 1);

		assert.deepEqual(picked[0]?.passage, {
			row: "a1",
			start: 5,
			end: 20,
			quote: "out to 50 teams",
			author: { kind: "agent" },
		});
	});

	it("keeps the rest of the sentence only for words the message says more than once", () => {
		const answer = find("[data-transcript-markdown]");
		answer.innerHTML = "<ul><li>Start small. Go in batches of 50 teams.</li><li>End at 50 teams</li></ul>";
		drag(answer, "50 teams");
		assert.deepEqual(picked[0]?.passage.around, { before: "Go in batches of ", after: "." });

		drag(answer, "Start small");
		assert.equal(picked[1]?.passage.around, undefined);
	});

	it("keeps the row of a table cell whose words the message repeats", () => {
		const answer = find("[data-transcript-markdown]");

		answer.innerHTML =
			"<table><tbody><tr><td>Flag</td><td>Low</td></tr><tr><td>Cutover</td><td>Low</td></tr></tbody></table>";

		drag(answer, "Low");
		assert.deepEqual(picked[0]?.passage.around, { before: "Flag | ", after: "" });
	});

	it("picks a passage of my own message and of someone else's, with who wrote it", () => {
		drag(find("#mine"), "old API");
		drag(find("#anna"), "on Friday");

		assert.deepEqual(
			picked.map((pick) => [pick.passage.quote, pick.passage.author]),
			[
				["old API", { kind: "me" }],
				["on Friday", { kind: "other", name: "Anna" }],
			],
		);
	});

	it("ignores a selection outside a message, and an empty one", () => {
		drag(find("#tool"), "ran ls");
		drag(find("#mine"), "");
		assert.deepEqual(picked, []);
	});

	it("finds a picked passage again, and nothing once its words changed", () => {
		drag(find("[data-transcript-markdown]"), "out to 50 teams");
		const passage = picked[0]?.passage;
		assert.ok(passage !== undefined);

		assert.deepEqual(
			rangesOf(scope, passage)?.map((range) => range.toString()),
			["out to ", "50 teams"],
		);

		find("b").textContent = "60 teams";
		assert.equal(rangesOf(scope, passage), undefined);
	});
});
