// The plugin's pages in a browser.
import assert from "node:assert/strict";
import type { TestContext } from "node:test";
import { BACKGROUND_CONTEXT as context, SIGN_IN_STORAGE, sleep } from "@earendil-works/pi-roam/v1";
import { SignIns } from "@earendil-works/pi-roam/v1/server/sign-in";
import { Browser, DESKTOP } from "@earendil-works/pi-roam/v1/testing";
import type { Roam } from "./roam.ts";

export interface Page {
	readonly browser: Browser;
	readonly wait: (condition: string) => Promise<void>;
	readonly press: (label: string) => Promise<void>;
	readonly reads: (text: string) => Promise<void>;
	/** Goes to a path without waiting for that very page: a browser that isn't signed in ends up elsewhere. */
	readonly visit: (path: string) => Promise<void>;
}

export async function pageOf(t: TestContext, { origin }: Roam): Promise<Page> {
	const browser = await Browser.start();
	t.after(async () => browser.close());
	await browser.size(DESKTOP);
	await browser.open(`${origin}/_pi-roam/signed-in`);

	/** Fails with what the page shows instead, since the browser itself waits without end. */
	const wait = async (condition: string): Promise<void> => {
		const shows = async (): Promise<unknown> => browser.evaluate(`location.href + "\\n" + document.body?.innerText`);

		const late = sleep(40_000, context).then(async () =>
			assert.fail(`${condition}, but the page shows ${String(await shows())}`),
		);

		await Promise.race([browser.wait(condition), late]);
	};

	const found = (label: string): string =>
		`[...document.querySelectorAll("button, a, [role=button]")].find((e) => e.checkVisibility() && (e.innerText.includes(${JSON.stringify(label)}) || e.ariaLabel === ${JSON.stringify(label)}))`;

	return {
		browser,
		wait,
		press: async (label) => {
			await wait(`document.readyState === "complete" && ${found(label)}`);
			await browser.evaluate(`void ${found(label)}.click()`);
		},
		reads: async (text) => wait(`document.body?.innerText.includes(${JSON.stringify(text)})`),
		visit: async (path) => {
			await browser.evaluate(`void setTimeout(() => location.assign(${JSON.stringify(path)}))`);
		},
	};
}

export async function openAsOwner(roam: Roam, { browser }: Page, path: string): Promise<void> {
	const { person } = roam.owner;

	const { token } = await roam.asServer(async (ctx) =>
		(await ctx.get(SignIns, {})).issue(
			{ person, name: "Pat", provider: "owner", subject: "owner", label: "", kind: "browser" },
			ctx,
		),
	);

	await browser.evaluate(`localStorage.setItem(${JSON.stringify(SIGN_IN_STORAGE)}, ${JSON.stringify(token)})`);
	await browser.open(`${roam.origin}${path}`);
}
