// Which plugin and file draw each part of a page, read from React's tree. The page's own error report maps a place in
// the built script to the plugin's file, so nothing here reads Pi Roam's insides.
import { basename } from "node:path";
import { setTimeout as wait } from "node:timers/promises";
import { BACKGROUND_CONTEXT as context, type PageError } from "@earendil-works/pi-roam/v1";
import { ServerRuntime } from "@earendil-works/pi-roam/v1/server";
import type { Browser, TestServer } from "@earendil-works/pi-roam/v1/testing";
import type { Part } from "../src/results.ts";

type Drawn = Pick<Part, "plugin" | "file" | "line">;

interface Found extends Omit<Part, "plugin" | "file" | "line"> {
	readonly fn: number;
}

interface Place {
	readonly scriptId: string;
	readonly lineNumber: number;
	readonly columnNumber: number;
}

interface Property {
	readonly name: string;
	readonly value?: { readonly objectId?: string; readonly value?: unknown };
}

interface Properties {
	readonly result: readonly Property[];
	readonly internalProperties?: readonly Property[];
}

/** As many frames as the page's error report takes, and as many reports as it takes in a minute, less a few. */
const FRAMES = 20;
const REPORTS = 15;

const ASKED = "workbench asks where";

const FIND = `(() => {
	const root = [...document.querySelectorAll("body *")].find((e) => Object.keys(e).some((k) => k.startsWith("__reactFiber")));
	const key = root && Object.keys(root).find((k) => k.startsWith("__reactFiber"));
	const fns = [], parts = [], seen = new Map();
	const codeOf = ({ type }) => typeof type === "function" ? type : typeof type?.render === "function" ? type.render : typeof type?.type === "function" ? type.type : undefined;
	window.__workbench = [];
	for (const e of document.querySelectorAll("body *")) {
		const own = e[key];
		if (!own || e.closest("svg") !== null && e.tagName !== "svg") continue;
		const { x, y, width, height } = e.getBoundingClientRect();
		if (width < 4 || height < 4 || x >= innerWidth || y >= innerHeight || x + width <= 0 || y + height <= 0 || !e.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
		const chain = [], slots = [];
		let by;
		for (let f = own.return; f; f = f.return) {
			const code = codeOf(f);
			if (code) chain.push(code);
			const name = f.type?.displayName;
			if (typeof name === "string" && name.startsWith("pi.") && !slots.includes(name)) slots.push(name);
			if (by === undefined && typeof f.key === "string" && /^[a-z-]+(\\.[a-z-]+){2,}$/.test(f.key)) by = f.key;
		}
		if (chain.length === 0) continue;
		const ids = chain.slice(0, 12).map((code) => { if (!seen.has(code)) { seen.set(code, fns.length); fns.push(code); } return seen.get(code); });
		window.__workbench.push(e);
		parts.push({ id: parts.length, x, y, width, height, text: (e.innerText ?? "").trim().replace(/\\s+/g, " ").slice(0, 80), slots: slots.slice(0, 6), by, chain: ids });
	}
	return { fns, parts: JSON.stringify(parts) };
})()`;

export class Parts {
	readonly #server: TestServer;
	/** What a place in the built script is in the plugins' files, kept while the script is the same. */
	readonly #known = new Map<string, Drawn | undefined>();
	#reports = 0;

	constructor(server: TestServer) {
		this.#server = server;
	}

	/** Every visible part of the page that a plugin's file draws: the nearest one that isn't Pi Roam's own frame. */
	async of(browser: Browser): Promise<Part[]> {
		const script = await browser.evaluate<string | undefined>(
			`performance.getEntriesByType("resource").map((e) => e.name).findLast((name) => /\\/plugins?\\.[^/]*\\.js$/.test(name))`,
		);

		if (script === undefined) {
			return [];
		}

		const answer = (await browser.call("Runtime.evaluate", { expression: FIND })) as {
			readonly result: { readonly objectId: string };
		};

		const made = await propertiesOf(browser, answer.result.objectId);
		const parts = JSON.parse(String(namedValue(made, "parts"))) as (Omit<Found, "fn"> & { chain: number[] })[];
		const list = made.result.find(({ name }) => name === "fns")?.value?.objectId ?? "";
		const places = await this.#placesOf(browser, list);
		const files = await this.#filesOf(browser, script, places);

		const { value: runtime } = await this.#server.host.registry(ServerRuntime, context);
		const folders = new Map(runtime.plugins.rows().all.map(({ dir }) => [basename(dir), dir]));

		return parts.flatMap(({ chain, ...part }) => {
			const file = chain.map((fn) => files[fn]).find((each) => each !== undefined);

			return file === undefined ? [] : [{ ...part, ...file, plugin: folders.get(file.plugin) ?? file.plugin }];
		});
	}

	async #placesOf(browser: Browser, list: string): Promise<(Place | undefined)[]> {
		const { result } = await propertiesOf(browser, list);

		return Promise.all(
			result
				.filter(({ name }) => /^\d+$/.test(name))
				.map(async ({ value }) => {
					const { internalProperties = [] } = await propertiesOf(browser, value?.objectId ?? "");
					const at = internalProperties.find(({ name }) => name === "[[FunctionLocation]]");

					return at?.value?.value as Place | undefined;
				}),
		);
	}

	async #filesOf(browser: Browser, script: string, places: readonly (Place | undefined)[]) {
		const keyOf = ({ lineNumber, columnNumber }: Place) => `${String(lineNumber + 1)}:${String(columnNumber + 1)}`;
		// React's own and Pi Roam's base stand in another script than the plugins.
		const plugins = mostlyPlugins(places);

		const mine = places.map((place) =>
			place !== undefined && place.scriptId === plugins ? keyOf(place) : undefined,
		);

		const asked = [...new Set(mine)].filter((key) => key !== undefined && !this.#known.has(key)) as string[];

		const reports = Array.from({ length: Math.ceil(asked.length / FRAMES) }, (_, index) => ({
			message: `${ASKED} ${String(this.#reports + index)}`,
			keys: asked.slice(index * FRAMES, (index + 1) * FRAMES),
		})).slice(0, REPORTS - this.#reports);

		this.#reports += reports.length;

		for (const { message, keys } of reports) {
			const stack = [message, ...keys.map((key, index) => `    at p${String(index)} (${script}:${key})`)].join("\n");

			await browser.evaluate(
				`(() => { const error = new Error(${JSON.stringify(message)}); error.stack = ${JSON.stringify(stack)}; dispatchEvent(new ErrorEvent("error", { error, message: error.message })); })()`,
			);
		}

		for (const { message, keys } of reports) {
			const lines = await this.#reported(message);

			for (const [index, key] of keys.entries()) {
				this.#known.set(key, placeIn(lines.find((each) => each.startsWith(`at p${String(index)} `))));
			}
		}

		return mine.map((key) => (key === undefined ? undefined : this.#known.get(key)));
	}

	/** The errors the pages really hit. */
	async errors(): Promise<readonly PageError[]> {
		return (await this.#all()).filter(({ message }) => !message.includes(ASKED));
	}

	async #all(): Promise<readonly PageError[]> {
		const { value: runtime } = await this.#server.host.registry(ServerRuntime, context);
		const view = await runtime.plugins.pageErrors({ advance: () => undefined, end: () => undefined }, context);
		view?.detach();

		return view?.value.errors ?? [];
	}

	async #reported(message: string): Promise<readonly string[]> {
		for (let tries = 0; tries < 50; tries++) {
			const error = (await this.#all()).findLast((each) => each.message.endsWith(message));

			if (error !== undefined) {
				return error.stack;
			}

			await wait(100);
		}

		return [];
	}
}

const propertiesOf = async (browser: Browser, objectId: string): Promise<Properties> =>
	(await browser.call("Runtime.getProperties", { objectId, ownProperties: true })) as Properties;

const namedValue = ({ result }: Properties, name: string): unknown =>
	result.find((property) => property.name === name)?.value?.value;

function placeIn(line: string | undefined): Drawn | undefined {
	const [, plugin, file, at] = line?.match(/\(([^/]+)\/(.+):(\d+):\d+\)$/) ?? [];

	return plugin === undefined || file === undefined || at === undefined
		? undefined
		: { plugin, file, line: Number(at) };
}

/** The id of the newest script that holds components: the plugins' one loads after the base. */
function mostlyPlugins(places: readonly (Place | undefined)[]): string | undefined {
	const ids = places.flatMap((place) => (place === undefined ? [] : [Number(place.scriptId)]));

	return ids.length === 0 ? undefined : String(Math.max(...ids));
}
