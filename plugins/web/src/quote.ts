// Finds a passage in a page's text, as an agent copied it.

/** What an agent may write otherwise than the page does: its spaces, quotes, dashes and Markdown marks. */
const LOOSE: Readonly<Record<string, string>> = {
	"'": "['‘’]",
	"‘": "['‘’]",
	"’": "['‘’]",
	'"': '["“”]',
	"“": '["“”]',
	"”": '["“”]',
	"-": "[-‐‑–—]",
	"–": "[-‐‑–—]",
	"—": "[-‐‑–—]",
};

export interface Passage {
	/** As the page has it. */
	readonly text: string;
	/** The heading it stands under; `""` for none. */
	readonly under: string;
}

/** Where `quote` stands in `text`, whose headings start with `#`; nothing when it isn't there word for word. */
export function passageIn(text: string, quote: string): Passage | undefined {
	const words = quote
		.replace(/^[\s"“”'‘’]+|[\s"“”'‘’]+$/g, "")
		.split(/[\s*_`|]+/)
		.filter((word) => word !== "");

	if (words.length === 0) {
		return undefined;
	}

	const pattern = words
		.map((word) => word.replace(/[\\^$.*+?()[\]{}|/'‘’"“”\-–—]/g, (char) => LOOSE[char] ?? `\\${char}`))
		.join("[\\s*_`|]+");

	const found = new RegExp(pattern, "iu").exec(text);

	if (found === null) {
		return undefined;
	}

	const heading = text
		.slice(0, found.index)
		.split("\n")
		.findLast((line) => /^#{1,6} /.test(line));

	return { text: found[0].replace(/\s+/g, " "), under: heading?.replace(/^#+ /, "") ?? "" };
}
