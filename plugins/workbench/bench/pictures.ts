// Pictures of a test Pi's pages, and what a page shows now.
import { randomUUID } from "node:crypto";
import { setTimeout as wait } from "node:timers/promises";
import { type Browser, DESKTOP, PHONE, type Viewport } from "@earendil-works/pi-roam/v1/testing";
import type { Look, Screen, Shot } from "../src/results.ts";
import type { Parts } from "./parts.ts";
import { ANSWER, type View } from "./world.ts";

export interface Picture {
	readonly shot: Shot;
	readonly image: string;
}

const WAIT_MS = 30_000;
/** A page sends its errors to the server a second after them, and never once it is left. */
const REPORT_MS = 1500;
export const WINDOW: Viewport = { ...DESKTOP, width: 1120, height: 720 };

/** Opens `view` and waits until the page stands still. */
export async function show(browser: Browser, origin: string, { path, press = [] }: View): Promise<void> {
	const before = browser.errors.length;
	await browser.open(`${origin}${path}`);

	await appears(
		browser,
		`document.querySelector("main")?.innerText.trim() && !document.querySelector("[aria-busy=true]")`,
		"the page",
	);

	await still(browser);

	for (const label of press) {
		const found = `[...document.querySelectorAll("button, a, [role=tab], [role=menuitem]")].find((e) => e.checkVisibility() && [e.innerText?.trim(), e.ariaLabel].includes(${JSON.stringify(label)}))`;
		await appears(browser, found, label);
		await browser.evaluate(`${found}.click()`);
		await still(browser);
	}

	if (browser.errors.length > before) {
		await wait(REPORT_MS);
	}
}

/** Says the first thing in the session, which starts its worker with the plugin's tools. */
export async function greet(browser: Browser, { origin, path }: { origin: string; path: string }): Promise<void> {
	await browser.size(WINDOW);
	await show(browser, origin, { title: "", path });
	await browser.type('[contenteditable="true"]', "Ship the checkout.");
	await browser.click('button[aria-label="Send"]');
	await appears(browser, `document.body.innerText.includes(${JSON.stringify(ANSWER)})`, "the agent's answer");
}

export async function takeLook(browser: Browser, origin: string, view: View, look: Look): Promise<Picture> {
	const size = look === "phone" ? PHONE : WINDOW;
	await browser.size(size);
	await browser.colorScheme(look === "dark" ? "dark" : "light");
	await show(browser, origin, view);

	return {
		shot: { id: randomUUID(), title: view.title, look, width: size.width, height: size.height },
		image: await imageOf(browser),
	};
}

export async function screenOf(browser: Browser, parts: Parts): Promise<Screen> {
	await still(browser);

	const { width, height } = await browser.evaluate<{ width: number; height: number }>(
		"({ width: innerWidth, height: innerHeight })",
	);

	return { image: await imageOf(browser), width, height, parts: await parts.of(browser) };
}

async function imageOf(browser: Browser): Promise<string> {
	const { data } = (await browser.call("Page.captureScreenshot", { format: "webp", quality: 82 })) as {
		readonly data: string;
	};

	return data;
}

/** The browser's own wait has no end outside Node's test runner. */
async function appears(browser: Browser, expression: string, what: string): Promise<void> {
	const shown = await browser.evaluate<boolean>(`new Promise((done) => {
		const end = performance.now() + ${String(WAIT_MS)};
		const look = () => { if (${expression}) done(true); else if (performance.now() > end) done(false); else setTimeout(look, 50); };
		look();
	})`);

	if (!shown) {
		throw new Error(`Waited ${String(WAIT_MS / 1000)} seconds for: ${what}`);
	}
}

/** Waits, up to 4 seconds, until nothing moves or loads for 0.3 seconds. */
export async function still(browser: Browser): Promise<void> {
	await browser.evaluate(`new Promise((done) => {
		let last, since = performance.now();
		const end = since + 4000;
		const look = () => {
			const moving = document.getAnimations().some((a) => a.playState === "running" && a.effect?.getComputedTiming().endTime !== Infinity);
			const now = document.body.innerText.length + ":" + document.querySelectorAll("*").length + ":" + [...document.querySelectorAll("button, h1, h2, p, li")].map((e) => Math.round(e.getBoundingClientRect().top)).join();
			if (moving || now !== last) { last = now; since = performance.now(); }
			if (performance.now() - since > 300 || performance.now() > end) done(true); else setTimeout(look, 50);
		};
		look();
	})`);
}
