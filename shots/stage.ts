// What the pictures in the READMEs are taken on: a throwaway Pi with a scripted model and made-up projects, on a page
// at twice the resolution. `npm run shots` takes them all, `PLUGIN=ask npm run shots` one plugin's.
import { mkdir, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { TestContext } from "node:test";
import { fileURLToPath } from "node:url";
import {
	BACKGROUND_CONTEXT as context,
	Person,
	type SessionId,
	SIGN_IN_STORAGE,
	sessionOf,
	type WorkspaceId,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import { Project } from "@earendil-works/pi-roam/v1/coding";
import type { ModelChoice } from "@earendil-works/pi-roam/v1/harness";
import { makeThing, makeWorkspace, Things } from "@earendil-works/pi-roam/v1/server";
import { SignIns } from "@earendil-works/pi-roam/v1/server/sign-in";
import { SessionDefaultsKind, SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import {
	callAnswer,
	ids,
	type OpenedPage,
	openPage,
	owner,
	Browser as PageBrowser,
	PHONE,
	Place,
	person,
	TEST_MODEL_PROVIDER,
	TEST_PLACES,
	targetPath,
	testModelProvider,
	type Viewport,
} from "@earendil-works/pi-roam/v1/testing";
import { BASES, isPlugin } from "../plugins/guide/src/catalog.ts";

export const WINDOW: Viewport = { width: 1200, height: 800, phone: false };
export { PHONE };

export type Browser = OpenedPage["browser"];

export interface Stage {
	readonly page: OpenedPage;
	readonly browser: Browser;
	readonly pi: WorkspaceId;
	readonly size: (viewport: Viewport) => Promise<void>;
	/** Saves what the page shows, or `selector` with some space around it, as `images/<name>.webp` of the plugin. */
	readonly shot: (name: string, selector?: string) => Promise<void>;
	/** Clicks what `selector` names once it stands still. */
	readonly press: (selector: string) => Promise<void>;
	/** Clicks the visible button or link that reads `label`, or is named so. */
	readonly choose: (label: string) => Promise<void>;
	readonly type: (selector: string, text: string) => Promise<void>;
	readonly reads: (text: string, selector?: string) => Promise<void>;
	/** Sends `text` in the open session and waits for `answer`. */
	readonly say: (text: string, answer: string) => Promise<void>;
}

export interface Home {
	readonly home: WorkspaceId;
	/** Makes a session and returns it; `open` shows it. */
	readonly session: (name: string) => Promise<SessionId>;
	readonly open: (session: SessionId) => Promise<void>;
}

/** The folder of plugin `name`, as a source for a test server. */
export const pluginFolder = (name: string): string => fileURLToPath(new URL(`../plugins/${name}/`, import.meta.url));

/** A page of Ana's Pi with `plugin`, what it stands on and `more` plugin folders, closed when the test ends. */
export async function stage(
	t: TestContext,
	plugin: string,
	{ more = [], viewport = WINDOW }: { readonly more?: readonly string[]; readonly viewport?: Viewport } = {},
): Promise<Stage> {
	// Roam's test places plugin has the same folder name as Places.
	const places = plugin === "places" || more.includes(pluginFolder("places")) ? [] : [TEST_PLACES];
	const bases = (isPlugin(plugin) ? (BASES[plugin] ?? []) : []).map(pluginFolder);
	const plugins = [...bases, pluginFolder(plugin), ...more, ...places, TEST_MODEL_PROVIDER];

	const page = await openPage(
		{ plugins, as: async (...on) => ({ ...(await owner(...on)), name: "Ana" }), viewport },
		context,
	);

	t.after(async () => page.close(context));
	const { browser, server } = page;

	await (await server.client(page.as, context)).root(async (ctx) => {
		const me = withTicks(await ctx.get(Person, { person: page.as.person }), "rename");
		await me?.renamePerson({ name: "Ana" }, ctx);
	}, context);

	const pi = await server.host.root(async (ctx) => (await ctx.get(Things, {})).pi({}, ctx), context);

	const size = async (next: Viewport): Promise<void> => {
		await browser.size(next);

		await browser.call("Emulation.setDeviceMetricsOverride", {
			width: next.width,
			height: next.height,
			deviceScaleFactor: 2,
			mobile: next.phone,
		});
	};

	await size(viewport);

	// Kept until the end: Roam marks a plugin as changed as soon as a file in its folder does.
	const taken = new Map<string, Buffer>();

	t.after(async () => {
		const folder = join(pluginFolder(plugin), "images");
		await mkdir(folder, { recursive: true });
		await Promise.all([...taken].map(async ([name, image]) => writeFile(join(folder, `${name}.webp`), image)));
	});

	const press = async (selector: string): Promise<void> => {
		await browser.wait(`document.querySelector(${JSON.stringify(selector)})`);
		await still(browser);
		await browser.click(selector);
	};

	return {
		page,
		browser,
		pi,
		size,
		press,
		shot: async (name, selector) => {
			await still(browser);
			const clip = selector === undefined ? undefined : await around(browser, selector);

			const { data } = (await browser.call("Page.captureScreenshot", {
				format: "webp",
				quality: 90,
				...(clip === undefined ? {} : { clip: { ...clip, scale: 1 } }),
			})) as { readonly data: string };

			taken.set(name, Buffer.from(data, "base64"));
		},
		choose: async (label) => {
			const found = `[...document.querySelectorAll("button, a, [role=menuitem]")].find((e) => e.checkVisibility() && [e.innerText?.trim(), e.ariaLabel].includes(${JSON.stringify(label)}))`;
			await browser.wait(found);
			await still(browser);
			await browser.evaluate(`${found}.click()`);
		},
		type: async (selector, text) => {
			await press(selector);
			await browser.call("Input.insertText", { text });
		},
		reads: async (text, selector = "body") =>
			browser.wait(
				`[...document.querySelectorAll(${JSON.stringify(selector)})].some((e) => e.innerText.includes(${JSON.stringify(text)}))`,
			),
		say: async (text, answer) => {
			await browser.wait(`document.querySelector('[contenteditable="true"]')`);
			await browser.type('[contenteditable="true"]', text);
			await browser.click('button[aria-label="Send"]');
			await browser.wait(`document.body.innerText.includes(${JSON.stringify(answer)})`);
		},
	};
}

/** A place called `name`, with a `folder` if given, whose new sessions run on a model that gives `answers` in turn. */
export async function homeWith(
	{ page, pi }: Stage,
	name: string,
	answers: readonly string[],
	folder?: string,
): Promise<Home> {
	const by = { kind: "person", person: page.as.person } as const;

	const home = await page.server.host.root(async (ctx) => {
		const things = await ctx.get(Things, {});
		const at = { workspace: pi, name, by };

		const made =
			folder === undefined
				? await makeWorkspace(things, Place, { ...at, input: {} }, ctx)
				: await makeWorkspace(things, Project, { ...at, input: { folder: ids.folder(folder) } }, ctx);

		return made.workspace;
	}, context);

	const model = await modelIn(page, home, answers);

	// A project has its own Session defaults, a plain place has none yet.
	if (folder === undefined) {
		await page.server.host.root(async (ctx) => {
			const defaults = { model, location: null, shared: true, opensWith: null };
			const at = { workspace: home, name: "Session defaults", input: { defaults }, by };
			await makeThing(await ctx.get(Things, {}), SessionDefaultsKind, at, ctx);
		}, context);
	}

	return {
		home,
		session: async (called) =>
			page.server.host.root(async (ctx) => {
				const at = { workspace: home, name: called, input: { model }, by };

				return sessionOf((await makeWorkspace(await ctx.get(Things, {}), SessionWorkspace, at, ctx)).workspace);
			}, context),
		open: async (session) => page.open(targetPath([pi, home, session], { kind: "workspace", workspace: session })),
	};
}

/** Someone else, with the open session in a browser of their own. */
export async function enter(
	at: Stage,
	{ home }: Home,
	name: string,
	role: "participant" | "viewer",
	view: Viewport,
): Promise<Browser> {
	const { server, origin } = at.page;
	const who = await person(server, { name, in: [home], role }, context);

	const { token } = await server.host.root(
		async (ctx) =>
			(await ctx.get(SignIns, {})).issue(
				{ person: who.person, name, provider: "test", subject: who.person, label: "shots", kind: "browser" },
				ctx,
			),
		context,
	);

	const path = await at.browser.evaluate<string>("location.pathname");
	const browser = await PageBrowser.start();
	await browser.open(`${origin}/_pi-roam/signed-in`);
	await browser.size(view);
	await browser.evaluate(`localStorage.setItem(${JSON.stringify(SIGN_IN_STORAGE)}, ${JSON.stringify(token)})`);
	await browser.open(`${origin}${path}`);

	return browser;
}

/** The visible button that reads `label`, as a script finds it. */
export const button = (label: string): string =>
	`[...document.querySelectorAll("button")].find((e) => e.checkVisibility() && e.innerText.trim() === ${JSON.stringify(label)})`;

/** A model for sessions in `workspace` that gives `answers` in turn. */
export async function modelIn(
	page: OpenedPage,
	workspace: WorkspaceId,
	answers: readonly string[],
): Promise<ModelChoice> {
	const provider = await testModelProvider(
		page.server,
		{ workspace, by: page.as, script: answers, name: "Demo" },
		context,
	);

	return { provider, model: ids.model("faux-1"), thinking: "off" } as const;
}

/** A model's answer that runs `code` in code mode. */
export const script = (...code: readonly string[]): string => callAnswer("codemode", { code: code.join("\n") });

/** The new folder `/tmp/<name>`, deleted when the test ends; a name of its own, as the pictures show it. */
export async function folderNamed(t: TestContext, name: string): Promise<string> {
	const folder = join("/tmp", name);
	await mkdir(folder);
	t.after(async () => rm(folder, { recursive: true, force: true }));

	return folder;
}

/** Waits, up to 6 seconds, until nothing fades, slides or scrolls for half a second; what spins forever may go on. */
async function still(browser: Browser): Promise<void> {
	await browser.evaluate(`new Promise((done) => {
		let last;
		let since = performance.now();
		const end = since + 6000;
		const look = () => {
			const moving = document.getAnimations().some((a) => a.playState === "running" && a.effect?.getComputedTiming().endTime !== Infinity);
			const now = document.body.innerText.length + ":" + [...document.querySelectorAll("button, h1, h2, p, li")].map((e) => Math.round(e.getBoundingClientRect().top)).join();
			if (moving || now !== last) { last = now; since = performance.now(); }
			if (performance.now() - since > 500 || performance.now() > end) done(true); else setTimeout(look, 50);
		};
		look();
	})`);
}

async function around(
	browser: Browser,
	selector: string,
): Promise<{ x: number; y: number; width: number; height: number }> {
	return browser.evaluate(`(() => {
		const { left, top, right, bottom } = document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect();
		const x = Math.max(0, left - 24), y = Math.max(0, top - 24);
		return { x, y, width: Math.min(innerWidth, right + 24) - x, height: Math.min(innerHeight, bottom + 24) - y };
	})()`);
}
