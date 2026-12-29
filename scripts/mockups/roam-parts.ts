// Writes `src/roam-parts.generated.ts`: Elanor's parts with what their own type files say about them, and the icons Pi Roam gives plugins. Run it again for
// each new Pi Roam: `node scripts/mockups/roam-parts.ts`.
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const elanor = fileURLToPath(new URL("../../node_modules/@earendil-works/elanor-react", import.meta.url));
const { version } = JSON.parse(readFileSync(join(elanor, "package.json"), "utf8")) as { version: string };
const index = join(elanor, "dist/index.d.ts");
const program = ts.createProgram([index], {
	moduleResolution: ts.ModuleResolutionKind.Bundler,
	jsx: ts.JsxEmit.ReactJSX,
});
const checker = program.getTypeChecker();
const kebab = (name: string): string => name.replace(/(?<=[a-z])(?=[A-Z])/gu, "-").toLowerCase();

const firstSentences = (text: string, max: number): string => {
	const flat = text.replace(/\s+/gu, " ").trim();
	const cut = flat.slice(0, max);

	return flat.length <= max ? flat : cut.slice(0, Math.max(cut.lastIndexOf(". ") + 1, 0) || max);
};

const aboutOf = (symbol: ts.Symbol): string => ts.displayPartsToString(symbol.getDocumentationComment(checker));

const real = (symbol: ts.Symbol): ts.Symbol =>
	(symbol.flags & ts.SymbolFlags.Alias) === 0 ? symbol : checker.getAliasedSymbol(symbol);

const isOwn = (symbol: ts.Symbol): boolean =>
	symbol.declarations?.some((each) => each.getSourceFile().fileName.includes("/elanor-react/")) ?? false;

/** Base UI's own attributes that a still picture shows, on the parts that have them. */
const SHOWN = new Set(["checked", "defaultChecked", "defaultValue", "disabled", "defaultOpen", "placeholder"]);
const HOLDS_VALUE = /button|checkbox|collaps|control|disclosure|dropdown|input|radio|search|switch|tabs|text-area/u;
/** Parts that place others on a live page, which a picture doesn't need. */
const LEFT_OUT =
	/^ui-(context-menu|navigation-menu|top-navigation|project-switcher|table-of-contents|image-viewer|side-navigation|layout|page$|composer\.suggestion)|provider$|handle$|\.(static-)?(portal|positioner|viewport|scrollbar|thumb-x|corner|backdrop|validity|collection|scroll-.*)$/u;

function kindOf(prop: ts.Symbol): string | undefined {
	const type = checker.getNonNullableType(checker.getTypeOfSymbol(prop));
	const shape = checker.typeToString(type, undefined, ts.TypeFormatFlags.NoTruncation);

	if (shape.includes("ReactElement") || shape.includes("ReactPortal")) {
		return "an icon's name or words";
	}

	if (
		shape === "boolean" ||
		(type.isUnion() && type.types.every((each) => (each.flags & ts.TypeFlags.BooleanLiteral) !== 0))
	) {
		return "boolean";
	}

	if (type.isUnion() && type.types.every((each) => each.isStringLiteral())) {
		return type.types.map((each) => (each.isStringLiteral() ? each.value : "")).join(" | ");
	}

	return /=>|\{/u.test(shape) ? undefined : shape.slice(0, 80);
}

function attributesOf(component: ts.Symbol, tag: string): Record<string, string> | undefined {
	const [call] = checker.getTypeOfSymbol(component).getCallSignatures();
	const props = call?.parameters[0];

	if (call === undefined || props === undefined) {
		return call === undefined ? undefined : {};
	}

	const attributes: Record<string, string> = {};

	for (const prop of checker.getTypeOfSymbol(props).getProperties()) {
		const { name } = prop;
		const isShown = isOwn(prop) || (SHOWN.has(name) && HOLDS_VALUE.test(tag));
		const kind = /^(on[A-Z]|children$|ref$|render$|className$|style$)/u.test(name) ? undefined : kindOf(prop);

		if (isShown && kind !== undefined) {
			const about = isOwn(prop) ? firstSentences(aboutOf(prop), 140) : "";
			attributes[name] = about === "" ? kind : `${kind}. ${about}`;
		}
	}

	return attributes;
}

const parts: Record<string, { about: string; attributes: Record<string, string> }> = {};
const source = program.getSourceFile(index);
const module = source === undefined ? undefined : checker.getSymbolAtLocation(source);

for (const exported of module === undefined ? [] : checker.getExportsOfModule(module)) {
	const symbol = real(exported);
	const inner = (symbol.flags & ts.SymbolFlags.ValueModule) === 0 ? [] : checker.getExportsOfModule(symbol);
	const pieces: [string, ts.Symbol][] =
		inner.length === 0
			? [[kebab(exported.name), symbol]]
			: inner.map((each) => [`${kebab(exported.name)}.${kebab(each.name)}`, real(each)]);

	for (const [tag, piece] of pieces) {
		const name = piece.name.at(0) ?? "";
		const attributes =
			name === name.toUpperCase() && (piece.flags & ts.SymbolFlags.Value) !== 0
				? attributesOf(piece, tag)
				: undefined;

		if (attributes !== undefined && !LEFT_OUT.test(`ui-${tag}`)) {
			parts[`ui-${tag}`] = { about: firstSentences(aboutOf(piece), 220), attributes };
		}
	}
}

const web = fileURLToPath(
	new URL("../../node_modules/@earendil-works/pi-roam/dist/src/api/v1/web.d.ts", import.meta.url),
);

const icons = [...readFileSync(web, "utf8").matchAll(/export \{ (\w+)Icon \} from/gu)]
	.map(([, name = ""]) => name)
	.toSorted((a, b) => a.localeCompare(b));

const file = fileURLToPath(new URL("../../plugins/mockups/src/roam-parts.generated.ts", import.meta.url));

writeFileSync(
	file,
	`// Made by scripts/mockups/roam-parts.ts from @earendil-works/elanor-react ${version} (MIT). Don't change it by hand.
export const ROAM_PARTS: Readonly<Record<string, { readonly about: string; readonly attributes: Readonly<Record<string, string>> }>> = ${JSON.stringify(parts, null, "\t")};

export const ROAM_ICONS: readonly string[] = ${JSON.stringify(icons)};
`,
);

execFileSync("biome", ["format", "--write", file], { stdio: "inherit" });
