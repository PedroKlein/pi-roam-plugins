// The running Pi Roam's own styles and fonts, for a frame that can't load anything of Pi's by itself. The sheets' own
// text is used: rules read back from the browser lose the text sizes that are set through variables.
const loaded = new Map<string, Promise<string>>();

async function once(url: string, read: (from: Response) => Promise<string>): Promise<string> {
	const kept = loaded.get(url);

	if (kept !== undefined) {
		return kept;
	}

	const text = fetch(url).then(read);
	loaded.set(url, text);
	text.catch(() => loaded.delete(url));

	return text;
}

export async function roamStyles(): Promise<string> {
	const sheets = [...document.styleSheets].filter(
		({ href }) => href === null || new URL(href).origin === location.origin,
	);

	const texts = await Promise.all(sheets.map(textOf));

	const adopted = document.adoptedStyleSheets.map(({ cssRules }) =>
		[...cssRules].map((rule) => rule.cssText).join("\n"),
	);

	const fonts = await Promise.all(sheets.flatMap(facesOf));

	return [...fonts, ...[...texts, ...adopted].map((text) => text.replaceAll(/@font-face\s*\{[^}]*\}/gu, ""))].join(
		"\n",
	);
}

async function textOf({ href, ownerNode }: CSSStyleSheet): Promise<string> {
	return href === null ? (ownerNode?.textContent ?? "") : once(href, async (from) => from.text());
}

/** The sheet's fonts that the page has loaded, each with its file inside. */
function facesOf({ href, cssRules }: CSSStyleSheet): Promise<string>[] {
	return [...cssRules]
		.filter((rule) => rule instanceof CSSFontFaceRule)
		.filter(({ style }) => isLoaded(style))
		.flatMap(({ cssText }) => {
			const file = /url\("?([^")]+)/u.exec(cssText)?.[1];

			return file === undefined
				? []
				: [once(new URL(file, href ?? location.href).href, dataOf).then((data) => cssText.replace(file, data))];
		});
}

function isLoaded(style: CSSStyleDeclaration): boolean {
	const bare = (family: string): string => family.replaceAll(/["']/gu, "");
	const range = style.getPropertyValue("unicode-range") || "U+0-10FFFF";

	return [...document.fonts].some(
		(font) =>
			font.status === "loaded" &&
			bare(font.family) === bare(style.getPropertyValue("font-family")) &&
			font.weight === style.getPropertyValue("font-weight") &&
			font.unicodeRange === range,
	);
}

export async function dataOf(from: Response): Promise<string> {
	const file = await from.blob();

	return new Promise((done, failed) => {
		const reader = new FileReader();

		reader.onload = () => {
			done(reader.result as string);
		};

		reader.onerror = () => {
			failed(reader.error ?? new Error("The font can't be read."));
		};

		reader.readAsDataURL(file);
	});
}
