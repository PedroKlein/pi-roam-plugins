// A session on a full page of a real Pi Roam whose agent answers from a script, and what tests do on that page.
import assert from "node:assert/strict";
import { BACKGROUND_CONTEXT as context, sessionOf, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import { Project } from "@earendil-works/pi-roam/v1/coding";
import { makeWorkspace, Things } from "@earendil-works/pi-roam/v1/server";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import {
	type Browser,
	ids,
	type OpenedPage,
	Place,
	targetPath,
	testModelProvider,
} from "@earendil-works/pi-roam/v1/testing";

/** Opens a session whose agent answers in turn and works in `folder`, if there is one, and says the first thing in it. */
export async function sessionSaying(
	page: OpenedPage,
	answers: readonly string[],
	folder?: string,
): Promise<{ readonly browser: Browser; readonly path: string; readonly home: WorkspaceId }> {
	const { server, as, browser } = page;
	const by = { kind: "person", person: as.person } as const;

	const { pi, home } = await server.host.root(async (ctx) => {
		const things = await ctx.get(Things, {});
		const workspace = await things.pi({}, ctx);
		const at = { workspace, name: "Trailhead", by };

		const made =
			folder === undefined
				? await makeWorkspace(things, Place, { ...at, input: {} }, ctx)
				: await makeWorkspace(things, Project, { ...at, input: { folder: ids.folder(folder) } }, ctx);

		return { pi: workspace, home: made.workspace };
	}, context);

	const provider = await testModelProvider(server, { workspace: home, by: as, script: answers }, context);

	const session = await server.host.root(async (ctx) => {
		const model = { provider, model: ids.model("faux-1"), thinking: "off" } as const;
		const at = { workspace: home, name: "Choose a hut", input: { model }, by };

		return sessionOf((await makeWorkspace(await ctx.get(Things, {}), SessionWorkspace, at, ctx)).workspace);
	}, context);

	const path = targetPath([pi, home, session], { kind: "workspace", workspace: session });
	await page.open(path);
	await browser.wait(`document.querySelector('[contenteditable="true"]')`);
	await browser.type('[contenteditable="true"]', "Draw it");
	await browser.click('button[aria-label="Send"]');

	return { browser, path, home };
}

/** Presses the button with this text or label. */
export async function press(browser: Browser, label: string, inside = "body"): Promise<void> {
	const found = `[...document.querySelectorAll(${JSON.stringify(`${inside} button, ${inside} [role=tab]`)})].find((e) => e.checkVisibility() && !e.disabled && (e.innerText.trim().endsWith(${JSON.stringify(label)}) || e.ariaLabel === ${JSON.stringify(label)}))`;
	await browser.wait(found);
	await browser.evaluate(`${found}.click()`);
}

export async function reads(browser: Browser, selector: string, text: string): Promise<void> {
	await browser.wait(
		`[...document.querySelectorAll(${JSON.stringify(selector)})].some((e) => e.innerText.includes(${JSON.stringify(text)}))`,
	);
}

export function noErrors({ server }: OpenedPage, browser: Browser): void {
	assert.deepEqual(browser.errors, []);
	assert.deepEqual(server.errors, []);
}

/** As in Pi Roam's Mac app, whose window has its buttons over the first 52 pixels of the page. */
export async function inMacWindow(browser: Browser): Promise<void> {
	await browser.evaluate(`document.documentElement.style.setProperty("--titlebar-area-height", "52px")`);
}

/** Whether all that is in `selector` begins below the window's buttons. */
export async function isClearOfWindow(browser: Browser, selector: string): Promise<boolean> {
	return browser.evaluate<boolean>(`(() => {
		const all = [...document.querySelectorAll(${JSON.stringify(selector)})];
		return all.length > 0 && all.every((each) => each.getBoundingClientRect().top >= 52);
	})()`);
}
