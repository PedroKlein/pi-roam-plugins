// Writes `src/kit-files.generated.ts`: the icons and fonts a screen can use, from Lucide (ISC) and Fontsource (OFL).
// Run it to update them: `npm pack` lucide-static and the fonts into one folder's node_modules, then
// node scripts/artifacts/kit.ts <that node_modules>
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const from = process.argv[2];

if (from === undefined) {
	throw new Error("Give the node_modules folder with lucide-static and @fontsource-variable.");
}

const FONTS = {
	Inter: "inter",
	Geist: "geist",
	"Geist Mono": "geist-mono",
	Figtree: "figtree",
	"Bricolage Grotesque": "bricolage-grotesque",
};

const lucide = join(from, "lucide-static");
const { version } = JSON.parse(readFileSync(join(lucide, "package.json"), "utf8")) as { version: string };

const drawing = (file: string): string =>
	readFileSync(join(lucide, "icons", file), "utf8")
		.replace(/^[\s\S]*?<svg[^>]*>|<\/svg>\s*$/gu, "")
		.replaceAll(/\s+/gu, " ")
		.replaceAll(/ ?\/> ?/gu, "/>")
		.trim();

const icons: Record<string, string> = {};
const same: Record<string, string> = {};
const names = new Map<string, string>();
const newer = new Set(Object.keys(JSON.parse(readFileSync(join(lucide, "icon-nodes.json"), "utf8")) as object));
const files = readdirSync(join(lucide, "icons")).filter((file) => file.endsWith(".svg"));

for (const file of files.toSorted((a, b) => Number(newer.has(b.slice(0, -4))) - Number(newer.has(a.slice(0, -4))))) {
	const name = file.slice(0, -4);
	const drawn = drawing(file);
	const known = names.get(drawn);

	if (known === undefined) {
		names.set(drawn, name);
		icons[name] = drawn;
	} else {
		same[name] = known;
	}
}

const fonts = Object.fromEntries(
	Object.entries(FONTS).map(([name, id]) => [
		name,
		readFileSync(join(from, "@fontsource-variable", id, "files", `${id}-latin-wght-normal.woff2`)).toString("base64"),
	]),
);

writeFileSync(
	new URL("../../plugins/artifacts/src/kit-files.generated.ts", import.meta.url),
	`// Made by scripts/artifacts/kit.ts from Lucide ${version} and Fontsource. Don't change it by hand.
export const ICONS: Readonly<Record<string, string>> = ${JSON.stringify(icons, null, "\t")};

/** Icons' other names, with the one each is drawn under. */
export const ICON_ALIASES: Readonly<Record<string, string>> = ${JSON.stringify(same, null, "\t")};

/** Latin letters of each font, all weights, as woff2. */
export const FONTS: Readonly<Record<string, string>> = ${JSON.stringify(fonts, null, "\t")};
`,
);
