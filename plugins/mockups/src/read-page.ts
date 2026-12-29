// What the agent's browser reads of a page. These functions' own text runs there, so they use nothing from outside
// themselves.

/** How a part looks; colours as `#rrggbb`, sizes in pixels. */
export interface Look {
	readonly colour: string;
	readonly background: string;
	readonly size: number;
	readonly weight: number;
	readonly corners: number;
	readonly border: string;
}

export interface ReadPart {
	readonly name: string;
	readonly role: string;
	/** Its own text, without that of the parts in it. */
	readonly text: string;
	/** All the text in it. */
	readonly full: string;
	readonly box: readonly [number, number, number, number];
	readonly look: Look;
}

export interface ReadPage {
	readonly parts: readonly ReadPart[];
	readonly flaws: readonly string[];
	/** Colours of the page's `--name` variables, by name. */
	readonly colours: Readonly<Record<string, string>>;
}

/** Reads every part of the page, what is wrong with it to the eye, and the colours of the variables `names`. */
export async function readPage(names: readonly string[]): Promise<ReadPage> {
	await document.fonts.ready;

	const pen = Object.assign(document.createElement("canvas"), { width: 1, height: 1 }).getContext("2d", {
		willReadFrequently: true,
	});

	const rgba = (colour: string): readonly [number, number, number, number] => {
		if (pen === null) {
			return [0, 0, 0, 0];
		}

		pen.clearRect(0, 0, 1, 1);
		pen.fillStyle = "rgb(0 0 0 / 0)";
		pen.fillStyle = colour;
		pen.fillRect(0, 0, 1, 1);
		const [r = 0, g = 0, b = 0, a = 0] = pen.getImageData(0, 0, 1, 1).data;

		return [r, g, b, a / 255];
	};

	const hex = (colour: string): string => {
		const [r, g, b, a] = rgba(colour);

		return a === 0 ? "none" : `#${[r, g, b].map((part) => part.toString(16).padStart(2, "0")).join("")}`;
	};

	const over = (
		top: readonly [number, number, number, number],
		below: readonly [number, number, number],
	): [number, number, number] => {
		const mix = (at: 0 | 1 | 2): number => top[at] * top[3] + below[at] * (1 - top[3]);

		return [mix(0), mix(1), mix(2)];
	};

	/** The colour behind an element; none where a picture or a gradient is. */
	const behind = (element: Element): [number, number, number] | undefined => {
		const layers: (readonly [number, number, number, number])[] = [];

		for (let at: Element | null = element; at !== null; at = at.parentElement) {
			const { backgroundColor, backgroundImage } = getComputedStyle(at);

			if (backgroundImage !== "none") {
				return undefined;
			}

			layers.unshift(rgba(backgroundColor));

			if ((layers[0]?.[3] ?? 0) === 1) {
				break;
			}
		}

		let colour: [number, number, number] =
			document.documentElement.dataset["colorScheme"] === "dark" ? [18, 18, 18] : [255, 255, 255];

		for (const layer of layers) {
			colour = over(layer, colour);
		}

		return colour;
	};

	const light = (colour: readonly number[]): number => {
		const [r = 0, g = 0, b = 0] = colour.map((part) => {
			const value = part / 255;

			return value <= 0.040_45 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
		});

		return 0.2126 * r + 0.7152 * g + 0.0722 * b;
	};

	// On one of Pi Roam's own pages only what the plugin puts there counts.
	const OWN = "#mockup-slot, [data-spot]";

	/** Where the box ends that `element` may fill to the right. */
	const roomFor = (element: Element): number => {
		for (let at = element.parentElement; at !== null && at !== document.body; at = at.parentElement) {
			if (getComputedStyle(at).overflowX !== "visible" || at.matches(OWN)) {
				return at.getBoundingClientRect().right;
			}
		}

		return window.innerWidth;
	};

	/** Whether a box that hides what doesn't fit ends above `bottom`. */
	const isCutBelow = (element: Element, bottom: number): boolean => {
		for (let at: Element | null = element; at !== null && at !== document.body; at = at.parentElement) {
			const { overflowY, position, webkitLineClamp } = getComputedStyle(at);

			if (webkitLineClamp !== "none" || position === "fixed") {
				return false;
			}

			if (/hidden|clip/u.test(overflowY) && at.getBoundingClientRect().bottom < bottom) {
				return true;
			}

			if (/auto|scroll/u.test(overflowY)) {
				return false;
			}
		}

		return false;
	};

	const roles: Readonly<Record<string, string>> = {
		A: "link",
		BUTTON: "button",
		H1: "heading",
		H2: "heading",
		H3: "heading",
		H4: "heading",
		INPUT: "field",
		TEXTAREA: "field",
		SELECT: "field",
		IMG: "picture",
	};

	const clean = (text: string): string => text.replace(/\s+/gu, " ").trim();
	const parts: ReadPart[] = [];
	const flaws = new Set<string>();
	const isPhone = window.innerWidth <= 480;

	const isOnRoam = document.querySelector(OWN) !== null;

	for (const element of document.body.querySelectorAll<HTMLElement | SVGElement>("*:not(script, style, svg *)")) {
		if (isOnRoam && element.closest(OWN) === null) {
			continue;
		}

		const style = getComputedStyle(element);
		const { x, y, width, height } = element.getBoundingClientRect();

		// Words for screen readers only are a box of a pixel or less.
		if (width <= 1 && height <= 1) {
			continue;
		}

		if (width === 0 || style.visibility === "hidden" || style.opacity === "0") {
			continue;
		}

		const own = clean(
			[...element.childNodes]
				.filter((node) => node.nodeType === Node.TEXT_NODE)
				.map((node) => node.textContent ?? "")
				.join(" "),
		);

		if (height === 0) {
			if (own !== "" && style.overflowY !== "visible") {
				flaws.add(`"${own.slice(0, 40)}" has no room at all: give it height`);
			}

			continue;
		}

		const role = element.getAttribute("role") ?? roles[element.tagName] ?? "";
		const name = element.dataset["name"] ?? "";
		const full = "innerText" in element ? clean(element.innerText) : "";
		const called = name || own.slice(0, 40) || (element.getAttribute("class") ?? "") || element.localName;
		const weight = Number(style.fontWeight);
		const size = Number.parseFloat(style.fontSize);

		const isBox = rgba(style.backgroundColor)[3] > 0 || Number.parseFloat(style.borderTopWidth) > 0;

		if (name !== "" || role !== "" || own !== "" || isBox) {
			parts.push({
				name,
				role,
				text: own,
				full: full.slice(0, 300),
				box: [Math.round(x + scrollX), Math.round(y + scrollY), Math.round(width), Math.round(height)],
				look: {
					colour: hex(style.color),
					background: hex(style.backgroundColor),
					size: Math.round(size * 10) / 10,
					weight,
					corners: Math.round(Number.parseFloat(style.borderTopLeftRadius) || 0),
					border: Number.parseFloat(style.borderTopWidth) === 0 ? "none" : hex(style.borderTopColor),
				},
			});
		}

		if (element.tagName === "TABLE") {
			const tooWide = Math.round(x + width - roomFor(element));

			if (tooWide > 2) {
				flaws.add(`a table is ${String(tooWide)} px wider than its place: drop columns, or put two facts in one`);
			}
		}

		const isOff = element.closest(":disabled, [aria-disabled=true]") !== null;

		if (own !== "" && !isOff) {
			const below = behind(element);

			if (below !== undefined) {
				const [a, b] = [light(over(rgba(style.color), below)), light(below)];
				const contrast = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
				const needs = size >= 24 || (size >= 18.6 && weight >= 700) ? 3 : 4.5;

				if (contrast < needs - 0.1) {
					flaws.add(`"${called}" is hard to read: contrast ${contrast.toFixed(1)}, needs ${String(needs)}`);
				}
			}

			if (x < 4 && !isOnRoam && style.position !== "absolute") {
				flaws.add(`"${called}" touches the left edge: put it in the look's layout`);
			}

			if (size < 11) {
				flaws.add(`"${called}" is only ${String(size)} px large`);
			}

			const range = document.createRange();
			range.selectNodeContents(element);
			const words = range.getBoundingClientRect();

			if (element.childElementCount === 0 && isCutBelow(element, words.bottom - size / 4)) {
				flaws.add(`"${called}" is cut off at the bottom: give it more height, or less in it`);
			}

			if (own.length <= 14 && size < 20 && own.includes(" ") && element.childElementCount === 0) {
				const lines = new Set([...range.getClientRects()].map((line) => Math.round(line.top)));

				if (lines.size > 1) {
					flaws.add(`"${called}" breaks into ${String(lines.size)} lines: give it room`);
				}
			}

			const isCut = style.overflowX !== "visible" && element.scrollWidth > element.clientWidth + 1;

			if (isCut && style.textOverflow !== "ellipsis") {
				flaws.add(`"${called}" is cut off on the right`);
			}

			if (
				style.whiteSpace === "nowrap" &&
				x + width > window.innerWidth + 1 &&
				element.closest("[data-scrolls]") === null
			) {
				flaws.add(`"${called}" runs off the screen`);
			}
		}

		if (isPhone && (role === "button" || element.matches(".btn")) && Math.min(width, height) < 36) {
			flaws.add(`"${called}" is ${String(Math.round(height))} px high, too small for a thumb`);
		}
	}

	const { scrollWidth } = document.documentElement;

	if (scrollWidth > window.innerWidth + 1) {
		flaws.add(`the content is ${String(scrollWidth - window.innerWidth)} px wider than the screen`);
	}

	const over16 = document.documentElement.scrollHeight - window.innerHeight;

	if (over16 > 1 && !document.body.hasAttribute("data-scroll")) {
		flaws.add(`the content is ${String(over16)} px taller than the screen`);
	}

	const probe = document.body.appendChild(document.createElement("i"));

	const colours = Object.fromEntries(
		names.map((name) => {
			probe.style.color = `var(--${name})`;

			return [name, hex(getComputedStyle(probe).color)];
		}),
	);

	probe.remove();

	return { parts, flaws: [...flaws].slice(0, 30), colours };
}
