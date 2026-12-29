// A plugin's part drawn with Pi Roam's own: its tags become the running Pi Roam's parts, in the middle of its own page.
import * as elanor from "@earendil-works/elanor-react";
import * as roam from "@earendil-works/pi-roam/v1/web";
import { type ComponentType, type CSSProperties, createElement, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { ROAM } from "../contract.ts";
import type { Drawn, Stage } from "./drawn.ts";
import type { RoamKit } from "./roam-kit.ts";
import { roamStyles } from "./roam-styles.ts";

type AnyPart = ComponentType<Record<string, unknown>>;

const SLOT = "mockup-slot";
const NAME = "MOCKUPNAME";

// A view beside the chat keeps its own room, and the start page gives a part none.
const PAGE_STYLE = `#${SLOT}{box-sizing:border-box;padding:16px}
#${SLOT}[data-stage="list"]{inline-size:100%;max-inline-size:800px;padding-block-start:32px;text-align:start}`;

let kit: Promise<RoamKit> | undefined;

async function loadKit(): Promise<RoamKit> {
	kit ??= fetch(ROAM).then(async (answer) => {
		if (!answer.ok) {
			throw new Error(`Pi Roam's pages didn't load (${String(answer.status)}).`);
		}

		return (await answer.json()) as RoamKit;
	});

	kit.catch(() => {
		kit = undefined;
	});

	return kit;
}

export async function drawnOnRoam(html: string, stage: Stage, title: string): Promise<Drawn> {
	const [{ pages, attributes }, styles] = await Promise.all([loadKit(), roamStyles()]);
	const faults = new Set<string>();
	const page = new DOMParser().parseFromString(pages[stage === "sessionDark" ? "session" : stage], "text/html");
	renameIn(page.body, title);
	followClasses(page, styles);

	const slot = page.getElementById(SLOT);
	const source = new DOMParser().parseFromString(html, "text/html");
	slot?.setAttribute("data-stage", stage);
	slot?.append(...withParts(source.body, attributes, faults), ...scriptsOf(source));

	return {
		html: page.documentElement.outerHTML,
		head: `${styles}\n${PAGE_STYLE}\n${stylesOf(source)}`,
		scheme: stage === "sessionDark" ? "dark" : "light",
		faults: [...faults],
	};
}

function renameIn(body: HTMLElement, title: string): void {
	const texts = document.createTreeWalker(body, NodeFilter.SHOW_TEXT);

	while (texts.nextNode() !== null) {
		texts.currentNode.nodeValue = texts.currentNode.nodeValue?.replaceAll(NAME, title) ?? null;
	}
}

/** Pi Roam's class names change with it: one it no longer has is taken as the only one that ends the same. */
function followClasses(page: Document, styles: string): void {
	const known = new Set([...styles.matchAll(/\.(-?[_a-z][\w-]*)/giu)].map(([, name]) => name ?? ""));
	const plain = (name: string): string => name.replace(/^chord_[0-9a-f]+_/u, "").replace(/__[\w-]{5}$/u, "");
	const byPlain = Map.groupBy(known, plain);

	for (const element of page.querySelectorAll("[class]")) {
		for (const name of [...element.classList].filter((each) => !known.has(each))) {
			const [now, ...others] = byPlain.get(plain(name)) ?? [];

			if (now !== undefined && others.length === 0) {
				element.classList.replace(name, now);
			}
		}
	}
}

const stylesOf = (source: Document): string =>
	[...source.querySelectorAll("style")].map(({ textContent }) => textContent).join("\n");

const scriptsOf = (source: Document): Element[] => [...source.querySelectorAll("script")];

const isPart = (value: unknown): value is AnyPart =>
	typeof value === "function" || (typeof value === "object" && value !== null && "$$typeof" in value);

const PARTS: ReadonlyMap<string, AnyPart> = new Map(
	Object.entries(elanor).flatMap(([name, value]): [string, AnyPart][] => {
		const tag = `ui-${name.toLowerCase()}`;

		if (isPart(value)) {
			return [[tag, value]];
		}

		return Object.entries(value).flatMap(([piece, part]): [string, AnyPart][] =>
			isPart(part) ? [[`${tag}.${piece.toLowerCase()}`, part]] : [],
		);
	}),
);

const ICONS: ReadonlyMap<string, AnyPart> = new Map(
	Object.entries(roam).flatMap(([name, value]): [string, AnyPart][] =>
		name.endsWith("Icon") && isPart(value) ? [[name.slice(0, -"Icon".length).toLowerCase(), value]] : [],
	),
);

/** The plugin's part with its tags drawn. Plain elements come back as they were written, with every attribute. */
function withParts(source: HTMLElement, attributes: RoamKit["attributes"], faults: Set<string>): ChildNode[] {
	const box = document.createElement("div");
	const written: Element[] = [];

	const iconOf = (name: string): ReactNode => {
		const Icon = ICONS.get(name.replace(/icon$/iu, "").toLowerCase());

		if (Icon === undefined) {
			faults.add(`there is no icon "${name}"`);

			return null;
		}

		return createElement(Icon);
	};

	const propsOf = (element: Element, tag: string): Record<string, unknown> => {
		const names = new Map((attributes[tag] ?? []).map((name) => [name.toLowerCase(), name]));

		return Object.fromEntries(
			[...element.attributes].flatMap(({ name, value }): [string, unknown][] => {
				const known = names.get(name) ?? names.get(name.replaceAll("-", ""));

				if (name === "class") {
					return [["className", value]];
				}

				if (name === "style") {
					return [["style", styleOf(element as HTMLElement)]];
				}

				if (known === undefined) {
					return name.startsWith("on") ? [] : [[PLAIN[name] ?? name, value]];
				}

				return [[known, known.startsWith("icon") ? iconOf(value) : readValue(value)]];
			}),
		);
	};

	const childrenOf = (element: Element): ReactNode[] => [...element.childNodes].map(nodeOf);

	const nodeOf = (node: ChildNode, key: number): ReactNode => {
		if (!(node instanceof Element)) {
			return node.nodeType === Node.TEXT_NODE ? node.textContent : null;
		}

		const tag = node.localName;

		if (tag === "style" || tag === "script") {
			return null;
		}

		if (tag === "ui-icon") {
			return <span key={key}>{iconOf(node.getAttribute("name") ?? "")}</span>;
		}

		const Part = PARTS.get(tag);

		if (Part !== undefined) {
			const container = tag.endsWith(".portal") ? { container: box } : {};

			return createElement(Part, { key, ...propsOf(node, tag), ...container }, ...childrenOf(node));
		}

		if (tag.startsWith("ui-")) {
			faults.add(`there is no part <${tag}>`);
		}

		return createElement(
			tag,
			{ key, "data-written": written.push(node) - 1 },
			...(node.hasChildNodes() ? childrenOf(node) : []),
		);
	};

	const root = createRoot(box, {
		onUncaughtError: (error) => {
			faults.add(`its parts can't be drawn: ${error instanceof Error ? error.message : String(error)}`);
		},
	});

	flushSync(() => {
		root.render(childrenOf(source));
	});

	const drawn = document.createElement("div");
	drawn.innerHTML = box.innerHTML;
	root.unmount();

	for (const element of drawn.querySelectorAll("[data-written]")) {
		const from = written[Number(element.getAttribute("data-written"))];
		element.removeAttribute("data-written");

		for (const { name, value } of from?.attributes ?? []) {
			element.setAttribute(name, value);
		}
	}

	return [...drawn.childNodes];
}

const PLAIN: Readonly<Record<string, string>> = {
	for: "htmlFor",
	maxlength: "maxLength",
	readonly: "readOnly",
	tabindex: "tabIndex",
};

const readValue = (written: string): unknown =>
	({ "": true, true: true, false: false })[written] ?? (/^-?\d+(\.\d+)?$/u.test(written) ? Number(written) : written);

function styleOf({ style }: HTMLElement): CSSProperties {
	const camel = (name: string): string =>
		name.startsWith("--") ? name : name.replaceAll(/-(.)/gu, (_, letter: string) => letter.toUpperCase());

	return Object.fromEntries([...style].map((name) => [camel(name), style.getPropertyValue(name)]));
}
