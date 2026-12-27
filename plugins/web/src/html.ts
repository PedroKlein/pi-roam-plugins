// A page's text out of its HTML: headings, lists, tables and code as Markdown, without menus, scripts and footers.

export interface PageText {
	readonly title: string;
	/** The day the page says it is from, as `2026-12-02`. */
	readonly date?: string;
	readonly text: string;
	readonly asksPassword: boolean;
}

const TOKEN = /<!--[\s\S]*?-->|<!\[CDATA\[[\s\S]*?\]\]>|<(\/?)([a-z][\w:-]*)((?:[^>"']|"[^"]*"|'[^']*')*)>|[^<]+|</gi;

/** Elements whose content nobody reads. */
const SKIPPED = ["nav", "footer", "button", "select", "dialog"];

/** Skipped too on a page that names no main part: in one, they hold its title and its notes. */
const AROUND = ["header", "aside"];

/** Their content is no HTML: it ends at their own end tag only. */
const RAW = /<(script|style|noscript|template|svg|iframe)\b[^>]*>[\s\S]*?<\/\1\s*>/gi;

const BLOCKS = new Set([
	"p",
	"div",
	"section",
	"article",
	"main",
	"ul",
	"ol",
	"table",
	"blockquote",
	"figure",
	"dl",
	"dt",
	"dd",
	"details",
	"summary",
	"hr",
]);

const VOID = new Set([
	"br",
	"hr",
	"img",
	"input",
	"meta",
	"link",
	"area",
	"base",
	"col",
	"embed",
	"source",
	"track",
	"wbr",
]);

const NAMED: Readonly<Record<string, string>> = {
	amp: "&",
	lt: "<",
	gt: ">",
	quot: '"',
	apos: "'",
	nbsp: " ",
	ndash: "–",
	mdash: "—",
	hellip: "…",
	copy: "©",
	reg: "®",
	lsquo: "‘",
	rsquo: "’",
	ldquo: "“",
	rdquo: "”",
	laquo: "«",
	raquo: "»",
	middot: "·",
	bull: "•",
	times: "×",
	euro: "€",
	rarr: "→",
	larr: "←",
	eacute: "é",
	egrave: "è",
	agrave: "à",
	aacute: "á",
	atilde: "ã",
	ccedil: "ç",
	iacute: "í",
	oacute: "ó",
	otilde: "õ",
	uacute: "ú",
	ntilde: "ñ",
	auml: "ä",
	ouml: "ö",
	uuml: "ü",
	szlig: "ß",
};

const decoded = (text: string): string =>
	text.replace(/&(?:#x([\da-f]+)|#(\d+)|(\w+));/gi, (whole, hex?: string, decimal?: string, name?: string) => {
		if (name !== undefined) {
			return NAMED[name] ?? whole;
		}

		const code = hex === undefined ? Number(decimal) : Number.parseInt(hex, 16);

		return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : whole;
	});

const attribute = (attributes: string, name: string): string | undefined => {
	const found = new RegExp(`(?:^|\\s)${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s"'>]+))`, "i").exec(attributes);

	return found === null ? undefined : decoded(found[1] ?? found[2] ?? found[3] ?? "").trim();
};

/** Reads `html`, the page's main part alone when it names one. */
export function textOfHtml(html: string): PageText {
	const title = decoded(/<title[^>]*>([\s\S]*?)<\/title>/i.exec(html)?.[1] ?? "")
		.replace(/\s+/g, " ")
		.trim();

	const date = dateOf(html);

	const body = html
		.replace(/<!--[\s\S]*?-->/g, "")
		.replace(RAW, " ")
		.replace(/<head\b[\s\S]*?<\/head\s*>/i, "");

	const main = longest(body, "main") ?? longest(body, "article");
	const inMain = main === undefined ? "" : markdown(main, new Set(SKIPPED));

	return {
		title,
		...(date === undefined ? {} : { date }),
		text: inMain.length > 200 ? inMain : markdown(body, new Set([...SKIPPED, ...AROUND])),
		asksPassword: /<input\b[^>]*type\s*=\s*["']?password/i.test(html),
	};
}

function longest(html: string, tag: string): string | undefined {
	const start = html.search(new RegExp(`<${tag}\\b`, "i"));
	const end = html.toLowerCase().lastIndexOf(`</${tag}`);

	return start === -1 || end <= start ? undefined : html.slice(start, end);
}

function dateOf(html: string): string | undefined {
	for (const [, attributes = ""] of html.matchAll(/<(?:meta|time)\b([^>]*)>/gi)) {
		const name =
			attribute(attributes, "property") ?? attribute(attributes, "name") ?? attribute(attributes, "itemprop");

		if (
			name === undefined
				? /\bdatetime\b/i.test(attributes)
				: /^(article:(modified|published)_time|date(Modified|Published)?|last-modified)$/i.test(name)
		) {
			const day = /^\d{4}-\d{2}-\d{2}/.exec(
				attribute(attributes, "content") ?? attribute(attributes, "datetime") ?? "",
			)?.[0];

			if (day !== undefined) {
				return day;
			}
		}
	}

	return undefined;
}

function markdown(html: string, skipped: ReadonlySet<string>): string {
	let out = "";
	let pre = 0;
	/** The skipped element being read, and those open inside it. */
	const hidden: string[] = [];

	const line = (blank = false): void => {
		out = `${out.replace(/[ \t]+$/, "")}${blank ? "\n\n" : "\n"}`;
	};

	for (const [token, slash, name, attributes = ""] of html.matchAll(TOKEN)) {
		if (name === undefined) {
			if (hidden.length === 0 && !token.startsWith("<!")) {
				const text = decoded(token);
				out += pre > 0 ? text : text.replace(/\s+/g, " ").replace(/^ /, /\s$/.test(out) ? "" : " ");
			}

			continue;
		}

		const tag = name.toLowerCase();
		const closing = slash === "/";

		if (hidden.length > 0 || skipped.has(tag) || (!closing && isHidden(attributes))) {
			if (closing) {
				const opened = hidden.lastIndexOf(tag);
				hidden.length = opened === -1 ? hidden.length : opened;
			} else if (!VOID.has(tag)) {
				hidden.push(tag);
			}

			continue;
		}

		const heading = /^h([1-6])$/.exec(tag)?.[1];

		if (heading !== undefined) {
			line(true);
			out += closing ? "" : `${"#".repeat(Number(heading))} `;
		} else if (tag === "pre") {
			pre = Math.max(0, pre + (closing ? -1 : 1));
			line(!closing);
			out += closing ? "```\n\n" : "```\n";
		} else if (tag === "li" || tag === "tr") {
			line();
			out += tag === "li" && !closing ? "- " : "";
		} else if (tag === "td" || tag === "th") {
			out += closing ? " | " : "";
		} else if (tag === "br") {
			line();
		} else if (tag === "code" && pre === 0) {
			out += "`";
		} else if (BLOCKS.has(tag)) {
			line(true);
		}
	}

	return out
		.replace(/[ \t]+\n/g, "\n")
		.replace(/^(#+|-) *\n+/gm, "$1 ")
		.replace(/^(#+|-) *$/gm, "")
		.replace(/ \|$/gm, "")
		.replace(/\n{3,}/g, "\n\n")
		.trim();
}

const isHidden = (attributes: string): boolean =>
	/(?:^|\s)hidden(?:\s|=|$)/i.test(attributes) ||
	/aria-hidden\s*=\s*["']?true/i.test(attributes) ||
	/display\s*:\s*none/i.test(attributes);
