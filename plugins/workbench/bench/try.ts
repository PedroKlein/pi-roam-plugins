// Tries a plugin in a test Pi: how each page looks to each person and screen, what fails, and what a Viewer can press
// that isn't for them.
import { basename } from "node:path";
import type { Browser } from "@earendil-works/pi-roam/v1/testing";
import type { Look, Problem, TryResult } from "../src/results.ts";
import { Parts } from "./parts.ts";
import { greet, type Picture, show, still, takeLook } from "./pictures.ts";
import { errorsOf, signedIn, type View, viewerOf, type World } from "./world.ts";

const LOOKS: readonly Look[] = ["light", "dark", "phone"];
const VIEWS_MAX = 4;
const PRESSES_MAX = 12;
const TEXT_MAX = 2000;

interface Button {
	readonly index: number;
	readonly label: string;
	readonly at: string;
}

export interface TryOptions {
	readonly world: World;
	readonly folder: string;
	readonly step: (text: string) => void;
}

export async function tryPlugin({ world, folder, step }: TryOptions): Promise<{
	readonly result: TryResult;
	readonly pictures: readonly Picture[];
}> {
	const { server, origin, owner } = world;
	const views = world.views.slice(0, VIEWS_MAX);
	const plugin = basename(folder);
	const parts = new Parts(server);
	const viewer = await viewerOf(world);
	const [mine, theirs] = await Promise.all([signedIn(server, owner), signedIn(server, viewer)]);
	const pictures: Picture[] = [];

	try {
		step("session");
		await greet(mine, { origin, path: world.chat });
		step("pictures");

		for (const view of views) {
			const seen = takeLook(theirs, origin, view, "viewer");

			for (const look of LOOKS) {
				pictures.push(await takeLook(mine, origin, view, look));
			}

			pictures.push(await seen);
		}

		// Read before anything is pressed: what a press breaks is told with the press.
		const broken = await problemsOf(world, [mine, theirs], parts);
		step("viewer");
		const pressed: Problem[] = [];

		for (const view of views) {
			pressed.push(...(await pressAll({ world, view, mine, theirs, parts, plugin })));
		}

		return {
			result: { shots: pictures.map(({ shot }) => shot), problems: [...broken, ...unique(pressed)] },
			pictures,
		};
	} finally {
		// One after the other: the last page to close ends the browser for both.
		await mine.close();
		await theirs.close();
	}
}

async function problemsOf({ server }: World, browsers: readonly Browser[], parts: Parts): Promise<Problem[]> {
	const pages = (await parts.errors()).map(({ message, where }) => ({
		kind: "page" as const,
		text: message.slice(0, TEXT_MAX),
		...(where === null ? {} : { at: where }),
	}));

	const logged = browsers.flatMap(({ errors }) => errors).map((text) => ({ kind: "page" as const, text }));
	const servers = errorsOf(server).map((text) => ({ kind: "server" as const, text }));

	return unique([
		...servers,
		...pages,
		// React logs again what the page already reported.
		...logged.filter(({ text }) => !pages.some((page) => text.includes(page.text))),
	]).map((problem) => ({ ...problem, text: problem.text.slice(0, TEXT_MAX) }));
}

interface PressOptions {
	readonly world: World;
	readonly view: View;
	readonly mine: Browser;
	readonly theirs: Browser;
	readonly parts: Parts;
	readonly plugin: string;
}

/** Presses each of the plugin's buttons a Viewer sees, each on a fresh page. */
async function pressAll({ world, view, mine, theirs, parts, plugin }: PressOptions): Promise<Problem[]> {
	const { origin } = world;
	const problems: Problem[] = [];
	await show(theirs, origin, view);
	const buttons = await buttonsOf(theirs, parts, plugin);

	for (const { index, label, at } of buttons.slice(0, PRESSES_MAX)) {
		await show(theirs, origin, view);
		const { changed, refused } = await press(theirs, index);

		if (refused !== undefined) {
			problems.push({ kind: "refused", label, text: refused.slice(0, TEXT_MAX), at });
		} else if (!changed) {
			await show(mine, origin, view);
			const same = (await buttonsOf(mine, parts, plugin)).find((button) => button.label === label);

			if (same !== undefined && (await press(mine, same.index)).changed) {
				problems.push({ kind: "nothing", label, text: "", at });
			}
		}
	}

	return problems;
}

async function buttonsOf(browser: Browser, parts: Parts, plugin: string): Promise<Button[]> {
	const drawn = (await parts.of(browser)).filter((part) => basename(part.plugin) === plugin);

	const found = await browser.evaluate<{ part: number; index: number; label: string }[]>(
		`[...document.querySelectorAll("button, [role=button]")].flatMap((e, index) => {
			const part = window.__workbench.indexOf(e);
			return part < 0 || e.disabled || e.ariaDisabled === "true" ? [] : [{ part, index, label: (e.ariaLabel ?? e.innerText).trim().slice(0, 80) }];
		})`,
	);

	return found.flatMap(({ part, index, label }) => {
		const by = drawn.find(({ id }) => id === part);

		return by === undefined ? [] : [{ index, label, at: `${by.file}:${String(by.line)}` }];
	});
}

const STATE = `JSON.stringify([location.href, document.body.innerText, document.querySelectorAll("*").length, [...document.querySelectorAll("button, [aria-expanded], [aria-selected], input")].map((e) => [e.ariaPressed, e.ariaExpanded, e.ariaSelected, e.ariaChecked, e.checked, e.disabled])])`;
const ALERTS = `[...document.querySelectorAll("[role=alert], [aria-live=assertive]")].map((e) => e.innerText.trim()).filter(Boolean)`;

async function press(
	browser: Browser,
	index: number,
): Promise<{ readonly changed: boolean; readonly refused: string | undefined }> {
	const before = await browser.evaluate<string>(STATE);
	const alerts = await browser.evaluate<string[]>(ALERTS);
	const errors = browser.errors.length;
	await browser.evaluate(`document.querySelectorAll("button, [role=button]")[${String(index)}]?.click()`);
	await still(browser);
	const now = await browser.evaluate<string[]>(ALERTS);
	const refused = now.find((text) => !alerts.includes(text)) ?? browser.errors[errors];

	return { changed: (await browser.evaluate<string>(STATE)) !== before, refused };
}

function unique(problems: readonly Problem[]): Problem[] {
	return [...new Map(problems.map((problem) => [JSON.stringify(problem), problem])).values()];
}
