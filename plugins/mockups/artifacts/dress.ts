// What a piece is drawn with, as a page and the agent's own browser both use it.
import type { Style } from "./looks.ts";

export type Scheme = "light" | "dark";

/** The styles of a drawing, and what is wrong with it as far as its text tells. */
export interface Dress {
	readonly css: string;
	readonly scheme: Scheme;
	readonly faults: readonly string[];
}

/** The scheme a look shows in: its own, or the other one when `isOther`. */
export function schemeOf({ look }: Style, isOther: boolean): Scheme {
	const own = look?.scheme ?? "light";
	const other = own === "light" ? "dark" : "light";

	return isOther ? other : own;
}

export function hasOther({ look }: Style): boolean {
	return look?.tokens.some(({ dark }) => dark !== undefined) ?? false;
}

/** The CSS variables `html` uses that neither it nor `css` sets, so that what they style shows wrong. */
export function unknownValues(html: string, css: string): string[] {
	const set = new Set([...`${css}\n${html}`.matchAll(/(--[\w-]+)["']?\s*[:,]/gu)].map(([, name]) => name));
	const used = new Set([...html.matchAll(/var\(\s*(--[\w-]+)\s*\)/gu)].map(([, name = ""]) => name));

	return [...used].filter((name) => !set.has(name)).map((name) => `there is no variable "${name}"`);
}

/** A drawing as a page of its own, for a browser that isn't in Pi Roam. */
export function documentOf(html: string, { css, scheme }: Dress, script = "()=>{}"): string {
	return `<!doctype html><html data-color-scheme="${scheme}"><meta charset="utf-8"><style>${css}</style>${html}<script>(${script})()</script></html>`;
}
