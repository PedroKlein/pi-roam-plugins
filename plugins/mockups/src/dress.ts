// What a plain screen is drawn with: its look's tokens and classes, and the icons and fonts it names. The page and the
// agent's own browser both use it, so they see the same screen.
import type { Style, System, Token } from "../contract.ts";

/** The icons and fonts there are; `aliases` are icons' other names. */
export interface Kit {
	readonly icons: Readonly<Record<string, string>>;
	readonly aliases: Readonly<Record<string, string>>;
	readonly fonts: Readonly<Record<string, string>>;
}

export type Scheme = "light" | "dark";

export interface Dress {
	readonly css: string;
	readonly scheme: Scheme;
	readonly faults: readonly string[];
}

const BASE = `html,body{margin:0}body{min-height:100vh;box-sizing:border-box}
[data-icon]{display:inline-block;flex:none;width:1.25em;height:1.25em;background:currentColor;-webkit-mask:var(--icon) center/contain no-repeat;mask:var(--icon) center/contain no-repeat}
body[data-scroll]{overflow-y:auto}`;

const IMPORT = /@import[^;]+;/gu;

/** The scheme a look shows in: its own, or the other one when `isOther`. */
export function schemeOf({ look }: Style, isOther: boolean): Scheme {
	const own = look?.scheme ?? "light";
	const other = own === "light" ? "dark" : "light";

	return isOther ? other : own;
}

export function hasOther({ look }: Style): boolean {
	return look?.tokens.some(({ dark }) => dark !== undefined) ?? false;
}

export function dressFor(style: Style, html: string, scheme: Scheme, kit: Kit): Dress {
	const { look } = style;
	const own = look?.css ?? "";
	const tokens = look === null ? [] : valuesOf(style, scheme);
	const values = tokens.map(({ name, value }) => `--${name}:${value}`).join(";");
	const all = `${values}${own}${html}`;
	const icons = iconsIn(`${own}${html}`, kit);
	// A screen without a look brings its own fonts: one it only names must not start to show differently.
	const fonts = look === null ? [] : Object.entries(kit.fonts).filter(([name]) => all.includes(name));

	return {
		css: [
			...(own.match(IMPORT) ?? []),
			...fonts.map(
				([name, file]) =>
					`@font-face{font-family:"${name}";font-weight:100 900;src:url(data:font/woff2;base64,${file}) format("woff2")}`,
			),
			`:root{color-scheme:${scheme};${values}}`,
			BASE,
			own.replaceAll(IMPORT, ""),
			icons.css,
		].join("\n"),
		scheme,
		faults: [...icons.faults, ...unknownValues(html, `${values};${own}`)],
	};
}

/** The CSS variables `html` uses that neither it nor `css` sets, so that what they style shows wrong. */
export function unknownValues(html: string, css: string): string[] {
	const set = new Set([...`${css}\n${html}`.matchAll(/(--[\w-]+)["']?\s*[:,]/gu)].map(([, name]) => name));
	const used = new Set([...html.matchAll(/var\(\s*(--[\w-]+)\s*\)/gu)].map(([, name = ""]) => name));

	return [...used].filter((name) => !set.has(name)).map((name) => `there is no variable "${name}"`);
}

/** The tokens with the values they have on this mockup. */
export function valuesOf({ look, tuned }: Style, scheme: Scheme): { readonly name: string; readonly value: string }[] {
	const values = (look?.tokens ?? []).map((token) => ({ name: token.name, value: valueIn(token, tuned, scheme) }));
	const main = tuned.some(({ name }) => name === "main") ? values.find(({ name }) => name === "main") : undefined;
	const onMain = main === undefined || tuned.some(({ name }) => name === "on-main") ? undefined : inkOn(main.value);

	return onMain === undefined
		? values
		: values.map((each) => (each.name === "on-main" ? { name: each.name, value: onMain } : each));
}

/** The look with what was tried on this mockup made its own. */
export function keptLook(style: Style, look: System): System {
	const valuesIn = (scheme: Scheme) => new Map(valuesOf(style, scheme).map(({ name, value }) => [name, value]));
	const [light, dark] = [valuesIn("light"), valuesIn("dark")];

	const tokens = look.tokens.map((token) => {
		const own = { ...token, value: light.get(token.name) ?? token.value };

		return token.dark === undefined ? own : { ...own, dark: dark.get(token.name) ?? token.dark };
	});

	return { ...look, tokens };
}

function valueIn(token: Token, tuned: Style["tuned"], scheme: Scheme): string {
	const own = tuned.find(({ name }) => name === token.name)?.value;

	if (own === undefined) {
		return scheme === "dark" ? (token.dark ?? token.value) : token.value;
	}

	if (scheme === "light") {
		return own;
	}

	const chosen = token.choices?.find(({ value }) => value === own)?.dark;

	return chosen ?? (token.kind === "colour" ? `color-mix(in oklab,${own} 68%,white)` : own);
}

/** Black or white, whichever reads better on a colour written as `#rrggbb`. */
function inkOn(colour: string): string | undefined {
	const parts = /^#([\da-f]{2})([\da-f]{2})([\da-f]{2})$/iu.exec(colour)?.slice(1);

	if (parts === undefined) {
		return undefined;
	}

	const [r = 0, g = 0, b = 0] = parts.map((part) => {
		const value = Number.parseInt(part, 16) / 255;

		return value <= 0.040_45 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
	});

	return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.25 ? "#111315" : "#ffffff";
}

function iconsIn(text: string, { icons, aliases }: Kit): { readonly css: string; readonly faults: readonly string[] } {
	const names = new Set([...text.matchAll(/data-icon=["']?([\w-]+)/gu)].map(([, name = ""]) => name));
	const missing = [...names].filter((name) => drawingOf(name) === undefined);

	function drawingOf(name: string): string | undefined {
		return icons[aliases[name] ?? name];
	}

	const css = [...names].map((name) => {
		const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="#000" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">${drawingOf(name) ?? ""}</svg>`;

		return `[data-icon="${name}"]{--icon:url("data:image/svg+xml,${encodeURIComponent(svg)}")}`;
	});

	return {
		css: css.join(""),
		faults: missing.map((name) => {
			const near = nearTo(name, [...Object.keys(icons), ...Object.keys(aliases)]);

			return `there is no icon "${name}"${near.length === 0 ? "" : `; there is ${near.join(", ")}`}`;
		}),
	};
}

function nearTo(name: string, names: readonly string[]): string[] {
	const words = name.split("-").filter((word) => word.length > 2);

	return names.filter((each) => words.some((word) => each.split("-").includes(word))).slice(0, 5);
}

/** A screen as a page of its own, for a browser that isn't in Pi Roam. */
export function documentOf(html: string, { css, scheme }: Dress, charts: string): string {
	return `<!doctype html><html data-color-scheme="${scheme}"><meta charset="utf-8"><style>${css}</style>${html}<script>(${charts})()</script></html>`;
}
