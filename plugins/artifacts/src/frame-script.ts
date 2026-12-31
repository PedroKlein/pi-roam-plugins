// What runs in a piece's frame. The server puts this function's own text into the frame's page, so it uses nothing from
// outside itself.
import type { Part } from "../share/contract.ts";
import type { Values } from "../share/drawing.tsx";
import type { Box, FoundPart } from "../share/web.tsx";
import type { FromFrame, ToFrame } from "./frame-talk.ts";

declare global {
	interface Window {
		drawCharts?: () => void;
	}
}

/** The frame's script: draws the piece it gets, finds its parts, and tells of presses that lead on. */
export function frameScript(): void {
	const channel = "pedroklein.artifacts";
	const whole = "button, a, input, select, textarea, label, h1, h2, h3, h4, h5, h6, p, li, img, svg, td, th";
	const faults = new Set<string>();
	let isDrawn = false;
	let framed: Promise<unknown> = Promise.resolve();
	let given: Values = {};
	let sought: readonly Part[] = [];
	let pointed: Element | null = null;

	// What the page marks as the piece, or all of it.
	const own = (): Element => document.querySelector('[data-piece="own"]') ?? document.body;

	const say = (message: FromFrame): void => {
		window.parent.postMessage({ channel, ...message }, "*");
	};

	const wordsOf = (element: Element): string => element.textContent.replace(/\s+/gu, " ").trim().slice(0, 200);

	const pathOf = (element: Element): string => {
		const steps: string[] = [];

		for (let at: Element | null = element; at !== null && at !== own(); at = at.parentElement) {
			const { localName } = at;
			const same = [...(at.parentElement?.children ?? [])].filter((each) => each.localName === localName);
			steps.unshift(`${localName}:nth-of-type(${String(same.indexOf(at) + 1)})`);
		}

		return steps.join(" > ");
	};

	/** What one reads first on it, cut between words: all of its text would run together. */
	const firstLineOf = (element: Element): string => {
		const [line = ""] = (element instanceof HTMLElement ? element.innerText : "").trim().split("\n");

		return line.length > 40 ? `${line.slice(0, 40).replace(/\s+\S*$/u, "")}…` : line;
	};

	const partOf = (element: Element): Part => {
		const text = wordsOf(element);
		const label = element.getAttribute("aria-label") ?? element.getAttribute("alt") ?? "";
		const name = element.getAttribute("data-name") ?? "";

		return {
			name: (name || label || firstLineOf(element) || element.localName).slice(0, 120),
			path: pathOf(element).slice(-1000),
			text,
		};
	};

	const boxOf = (element: Element): Box => {
		const { x, y, width, height } = element.getBoundingClientRect();

		return { x, y, w: width, h: height };
	};

	const find = ({ name, path, text }: Part): Element | undefined => {
		if (path === "") {
			return own();
		}

		const named = [...document.querySelectorAll(`[data-name="${CSS.escape(name)}"]`)];

		if (named.length > 0) {
			return named.find((each) => wordsOf(each) === text) ?? named[0];
		}

		const tag = /([a-z0-9-]+):nth-of-type\(\d+\)$/u.exec(path)?.[1] ?? "*";
		const same = text === "" ? [] : [...own().querySelectorAll(tag)].filter((each) => wordsOf(each) === text);

		if (same.length === 1) {
			return same[0];
		}

		const there = own().querySelector(`:scope > ${path}`);

		return there === null || there.hasAttribute("data-name") ? undefined : there;
	};

	const heightNow = (): number => Math.ceil(document.body.getBoundingClientRect().height);

	const tellPlaces = (): void => {
		say({
			kind: "found",
			boxes: sought.map((part) => {
				const at = find(part);

				return at === undefined ? null : boxOf(at);
			}),
		});
	};

	const tellFaults = (): void => {
		const { scrollWidth, scrollHeight } = document.documentElement;
		const isLong = document.body.hasAttribute("data-scroll");
		const over = [isLong ? 0 : scrollHeight - window.innerHeight, scrollWidth - window.innerWidth] as const;

		const sizes = [
			...(over[0] > 1 ? [`its content is ${String(over[0])} px taller than its frame`] : []),
			...(over[1] > 1 ? [`its content is ${String(over[1])} px wider than its frame`] : []),
		];

		say({
			kind: "drawn",
			faults: [...sizes, ...faults].slice(0, 20),
			height: heightNow(),
		});
	};

	const typed = (): Values => {
		const values: Record<string, string> = { ...given };

		for (const field of document.querySelectorAll<HTMLInputElement>("[name]:is(input, select, textarea)")) {
			if (field.type === "checkbox") {
				values[field.name] = field.checked ? "yes" : "";
			} else if (field.type !== "radio" || field.checked) {
				values[field.name] = field.value;
			}
		}

		return values;
	};

	const fill = (): void => {
		for (const field of document.querySelectorAll<HTMLInputElement>("[name]:is(input, select, textarea)")) {
			const value = given[field.name];

			if (value === undefined) {
				continue;
			}

			if (field.type === "checkbox") {
				field.checked = value !== "";
			} else if (field.type === "radio") {
				field.checked = field.value === value;
			} else {
				field.value = value;
			}
		}

		for (const element of document.querySelectorAll<HTMLElement>("[data-value]")) {
			const value = given[element.dataset["value"] ?? ""];

			if (value !== undefined && value !== "") {
				element.textContent = value;
			}
		}
	};

	const draw = (html: string, head: string, scheme: string): void => {
		const drawn = new DOMParser().parseFromString(html, "text/html");
		document.documentElement.dataset["colorScheme"] = scheme;
		document.documentElement.style.colorScheme = scheme;
		const style = document.createElement("style");
		style.textContent = head;

		document.head.querySelectorAll("style, link").forEach((old) => {
			old.remove();
		});

		document.head.append(style, ...drawn.head.childNodes);

		document.documentElement.className = drawn.documentElement.className;

		for (const { name, value } of drawn.body.attributes) {
			document.body.setAttribute(name, value);
		}

		document.body.replaceChildren(...drawn.body.childNodes);

		framed = Promise.all(
			[...document.querySelectorAll("iframe")].map(
				async (frame) =>
					new Promise((loaded) => {
						frame.addEventListener("load", () => {
							loaded(frame.contentDocument?.fonts.ready);
						});
					}),
			),
		);

		fill();
		window.drawCharts?.();

		for (const old of document.querySelectorAll("head script ~ script, body script")) {
			const script = document.createElement("script");

			for (const { name, value } of old.attributes) {
				script.setAttribute(name, value);
			}

			script.async = false;
			script.textContent = old.textContent;
			old.replaceWith(script);
		}

		document.dispatchEvent(new Event("DOMContentLoaded"));
		window.dispatchEvent(new Event("load"));

		void document.fonts.ready.then(() => {
			isDrawn = true;
			// Not an animation frame: a frame out of sight gets none.
			setTimeout(tellFaults);

			new ResizeObserver(() => {
				say({ kind: "height", height: heightNow() });

				if (sought.length > 0) {
					tellPlaces();
				}
			}).observe(document.body);
		});
	};

	const still = (): string => {
		const copy = document.documentElement.cloneNode(true) as HTMLElement;
		const canvases = document.querySelectorAll("canvas");

		copy.querySelectorAll("canvas").forEach((canvas, at) => {
			const image = document.createElement("img");
			image.src = canvases[at]?.toDataURL() ?? "";
			image.className = canvas.className;
			image.style.cssText = canvas.style.cssText;
			canvas.replaceWith(image);
		});

		copy.querySelectorAll("script").forEach((script) => {
			script.remove();
		});

		return `<!doctype html>${copy.outerHTML}`;
	};

	const partAt = (x: number, y: number): Element | null => {
		const at = document.elementFromPoint(x, y);

		if (at === null || at === own() || !own().contains(at)) {
			return null;
		}

		return at.closest("[data-name]") ?? at.closest(whole) ?? at;
	};

	const foundAt = (at: Element | null): FoundPart | null =>
		at === null ? null : { part: partOf(at), box: boxOf(at) };

	const point = ({ clientX, clientY }: PointerEvent): void => {
		const at = partAt(clientX, clientY);

		if (at !== pointed) {
			pointed = at;
			say({ kind: "point", found: foundAt(at) });
		}
	};

	const note = (fault: string): void => {
		faults.add(fault.slice(0, 300));

		if (isDrawn) {
			tellFaults();
		}
	};

	window.addEventListener("message", ({ source, data }: MessageEvent<ToFrame>) => {
		if (source !== window.parent) {
			return;
		}

		if (data.kind === "draw") {
			given = data.values;
			draw(data.html, data.head, data.scheme);
		} else if (data.kind === "at") {
			const at = partAt(data.x, data.y);
			say({ kind: "at", id: data.id, found: foundAt(at) });
		} else if (data.kind === "still") {
			say({ kind: "still", html: still() });
		} else if (data.kind === "print") {
			void framed.then(() => {
				window.print();
			});
		} else {
			sought = data.parts;
			tellPlaces();
		}
	});

	window.addEventListener("error", (event) => {
		note(event.message === "" ? "something it loads isn't there" : `its script failed: ${event.message}`);
	});

	window.addEventListener("afterprint", () => {
		say({ kind: "printed" });
	});

	document.addEventListener("securitypolicyviolation", ({ blockedURI }) => {
		note(`it may not load ${blockedURI}`);
	});

	window.addEventListener("keydown", ({ key, defaultPrevented, target }) => {
		if (!defaultPrevented && (key === "Escape" || !(target as Element).matches("input, select, textarea"))) {
			say({ kind: "key", key });
		}
	});

	document.addEventListener("pointermove", point);
	document.addEventListener("pointerdown", point);

	document.addEventListener("click", (event) => {
		const pressed = event.target instanceof Element ? event.target : null;
		const to = pressed?.closest("[data-to]")?.getAttribute("data-to");

		if (pressed?.closest("a") !== null) {
			event.preventDefault();
		}

		if (to !== null && to !== undefined) {
			say({ kind: "go", to, values: typed() });
		}
	});

	say({ kind: "ready" });
}
