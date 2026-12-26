import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { it } from "node:test";
import { stylesOf } from "../src/theme-file.ts";
import { themeFile } from "./theme.ts";

const PREFIX = "--semantic-color-";

/** Each `--semantic-color-*` property of Pi's stylesheet, with its values (light first, then dark). */
function piColors(): Map<string, Set<string>> {
	const require = createRequire(import.meta.resolve("@earendil-works/pi-roam/v1"));
	const css = readFileSync(require.resolve("@earendil-works/design-tokens/pi.css"), "utf8");
	const colors = new Map<string, Set<string>>();

	for (const [, name = "", value = ""] of css.matchAll(/(--semantic-color-[\w-]+)\s*:\s*([^;]+);/g)) {
		colors.set(name, (colors.get(name) ?? new Set()).add(value));
	}

	return colors;
}

it("sets only colours Pi's stylesheet has", () => {
	const known = piColors();
	const set = Object.keys(stylesOf(themeFile())).filter((name) => name.startsWith(PREFIX));
	assert.ok(set.length > 0);

	assert.deepEqual(
		set.filter((name) => !known.has(name)),
		[],
	);
});

it("sets every colour Pi draws differently in light and dark", () => {
	const set = stylesOf(themeFile());

	const left = [...piColors()].filter(([name, values]) => values.size > 1 && !(name in set)).map(([name]) => name);

	assert.deepEqual(left, []);
});

it("fills in the slots a theme leaves out", () => {
	const styles = stylesOf(themeFile({ accent: "#112233" }));
	assert.equal(styles["--semantic-color-text-information"], "#112233");
	assert.equal(styles["color-scheme"], "dark");
});

it("takes a theme's syntax colours and passes over slots Pi has no use for", () => {
	const styles = stylesOf(themeFile({ cursor: "#ffffff", syntax: { keyword: "#112233", operator: "#ffffff" } }));
	assert.equal(styles["--semantic-color-text-code-keyword"], "#112233");
});

it("refuses a file that isn't a theme", () => {
	assert.throws(() => stylesOf("{}"), /not a theme\.json/);
	assert.throws(() => stylesOf(themeFile({ bg: "url(x)" })), /not a theme\.json/);
});
