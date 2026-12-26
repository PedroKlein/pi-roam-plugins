import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";
import { watchHold } from "../src/hold.ts";
import type { Picked } from "../src/passages.ts";
import { pinpoint } from "../src/pinpoint.ts";

const TRANSCRIPT = `
<div data-attach-drop="">
	<div data-row-key="r1">
		<article data-transcript-answer="final"><div data-transcript-markdown=""><p id="one">First <a href="#x">link</a>.</p><ul><li id="two">An item</li></ul></div></article>
	</div>
	<div data-row-key="r2"><article data-transcript-user="own"><div><p id="three">Mine.</p></div></article></div>
	<textarea id="field"></textarea>
</div>`;

let scope: HTMLElement;
let targets: (string | undefined)[];
let picks: Picked[];
let exits: number;
let stop: (() => void) | undefined;

beforeEach(() => {
	document.body.innerHTML = TRANSCRIPT;
	scope = find("[data-attach-drop]") as HTMLElement;
	targets = [];
	picks = [];
	exits = 0;
	Object.defineProperty(Element.prototype, "scrollIntoView", { value: () => undefined, configurable: true });
});

afterEach(() => {
	stop?.();
	document.body.innerHTML = "";
});

function find(selector: string): Element {
	const element = document.querySelector(selector);
	assert.ok(element !== null, selector);

	return element;
}

function start(keys: boolean, at?: Node) {
	stop = pinpoint(
		scope,
		{ keys, ...(at === undefined ? {} : { at }) },
		{
			target: (block) => targets.push(block?.id),
			pick: (picked) => picks.push(picked),
			exit: () => {
				exits += 1;
			},
		},
	);
}

function key(name: string, on: EventTarget = document.body) {
	const event = new KeyboardEvent("keydown", { key: name, bubbles: true, cancelable: true });
	on.dispatchEvent(event);

	return event.defaultPrevented;
}

describe("Pinpoint", () => {
	it("targets the block under the pointer and picks it on a click, not following a link", () => {
		start(false);
		find("a").dispatchEvent(new PointerEvent("pointermove", { bubbles: true }));
		const click = new MouseEvent("click", { bubbles: true, cancelable: true });
		find("a").dispatchEvent(click);
		assert.deepEqual(targets, ["one"]);
		assert.equal(click.defaultPrevented, true);

		assert.deepEqual(
			picks.map((pick) => pick.passage.quote),
			["First link."],
		);
	});

	it("starts at the block under the pointer when it turns on", () => {
		start(false, find("#two").firstChild ?? undefined);
		assert.deepEqual(targets, ["two"]);
	});

	it("moves between blocks with j and k, picks with Enter and ends with Escape", () => {
		start(true);
		assert.equal(key("k"), true);
		key("k");
		key("j");
		key("ArrowUp");
		key("Enter");
		key("Escape");
		assert.deepEqual(targets, ["three", "two", "three", "two"]);

		assert.deepEqual(
			picks.map((pick) => pick.passage.quote),
			["An item"],
		);

		assert.equal(exits, 1);
	});

	it("leaves keys alone without keys on, and in a field", () => {
		start(false);
		assert.equal(key("j"), false);
		stop?.();
		start(true);
		assert.equal(key("j", find("#field")), false);
		assert.deepEqual(targets, []);
	});
});

describe("holding Cmd+Shift", () => {
	it("is on while both are held, and off at a release, another key or leaving the window", () => {
		const held: boolean[] = [];
		const end = watchHold(window, (on) => held.push(on));

		const down = (name: string, meta: boolean, shift: boolean) =>
			window.dispatchEvent(new KeyboardEvent("keydown", { key: name, metaKey: meta, shiftKey: shift }));

		down("Meta", true, false);
		down("Shift", true, true);
		window.dispatchEvent(new KeyboardEvent("keyup", { key: "Shift", metaKey: true }));
		down("Shift", true, true);
		down("p", true, true);
		down("Shift", true, true);
		window.dispatchEvent(new Event("blur"));
		end();
		assert.deepEqual(held, [true, false, true, false, true, false]);
	});
});
