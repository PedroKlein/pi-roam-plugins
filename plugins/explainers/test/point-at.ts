// Moves the pointer over a part of an explainer until it is on what has this name.
import assert from "node:assert/strict";
import type { OpenedPage } from "@earendil-works/pi-roam/v1/testing";

export async function pointAt(browser: OpenedPage["browser"], piece: string, name: string): Promise<void> {
	const frame = await browser.evaluate<{
		readonly x: number;
		readonly y: number;
		readonly w: number;
		readonly h: number;
	}>(`(() => {
		const { x, y, width, height } = document.querySelector('[data-piece="${piece}"] iframe').getBoundingClientRect();
		return { x, y, w: width, h: height };
	})()`);

	for (let y = 10; y < frame.h; y += 14) {
		for (let x = 10; x < frame.w; x += 24) {
			await browser.call("Input.dispatchMouseEvent", { type: "mouseMoved", x: frame.x + x, y: frame.y + y });

			if (await browser.evaluate<boolean>(`document.querySelector('[aria-label="Ask about ${name}"]') !== null`)) {
				return;
			}
		}
	}

	assert.fail(`nothing is called ${name}`);
}
