import assert from "node:assert/strict";
import { beforeEach, describe, it } from "node:test";
import { componentPage } from "@earendil-works/pi-roam/v1/testing/component";
import { blockAt, blocksIn, pickBlock } from "../src/blocks.ts";

// An answer as the transcript draws it (trimmed): a heading, a paragraph, a list with a nested one, a quote, a code
// block with its Copy button, a table; then my own message.
const TRANSCRIPT = `
<div data-attach-drop="">
	<div data-row-key="r1">
		<article data-transcript-answer="final"><div data-transcript-markdown=""><div data-text-context="prose"><h2>Plan</h2><p>Intro with <strong>bold</strong>.</p><ul><li>first item</li><li>second item<ul><li>nested item</li></ul></li></ul><blockquote><p>a quote</p></blockquote><div data-code-snippet="" data-variant="block"><div><pre><code><span>const a = 1;
</span><span>const b = 2;</span></code></pre></div><span><button type="button" aria-label="Copy"></button></span></div><div><table><thead><tr><th>a</th></tr></thead><tbody><tr><td>1</td></tr></tbody></table></div><p>Last paragraph.</p></div></div></article>
	</div>
	<div data-row-key="r2">
		<article data-transcript-user="own"><div><div><p>Ship it on Friday.</p></div></div><time>23:06</time></article>
	</div>
	<div data-row-key="r3"><div data-transcript-steps=""><p>ran ls</p></div></div>
</div>`;

let scope: HTMLElement;

beforeEach(async () => {
	await componentPage();
	document.body.innerHTML = TRANSCRIPT;
	scope = find("[data-attach-drop]") as HTMLElement;
});

function find(selector: string): Element {
	const element = document.querySelector(selector);
	assert.ok(element !== null, selector);

	return element;
}

describe("blocks", () => {
	it("lists the blocks of every message in order, innermost first", () => {
		assert.deepEqual(
			blocksIn(scope).map((block) => pickBlock(scope, block)?.passage.quote),
			[
				"Plan",
				"Intro with bold.",
				"first item",
				"second item",
				"nested item",
				"a quote",
				"const a = 1;\nconst b = 2;",
				"a",
				"1",
				"Last paragraph.",
				"Ship it on Friday.",
			],
		);
	});

	it("finds the block a node lies in", () => {
		const bold = find("strong").firstChild;
		assert.equal(blockAt(scope, bold)?.tagName, "P");
		assert.equal(blockAt(scope, find("li li").firstChild)?.textContent, "nested item");
		assert.equal(blockAt(scope, find("code span"))?.hasAttribute("data-code-snippet"), true);
		assert.equal(blockAt(scope, find("[data-transcript-steps] p")), undefined);
	});

	it("picks a block as a passage: its row, its words, code marked", () => {
		const intro = pickBlock(scope, find("p"));

		assert.deepEqual(intro?.passage, {
			row: "r1",
			start: 4,
			end: 20,
			quote: "Intro with bold.",
			author: { kind: "agent" },
		});

		const code = pickBlock(scope, find("[data-code-snippet]"));
		assert.equal(code?.passage.code, true);
		const mine = pickBlock(scope, find("[data-transcript-user] p"));
		assert.deepEqual([mine?.passage.quote, mine?.passage.author], ["Ship it on Friday.", { kind: "me" }]);
	});
});
