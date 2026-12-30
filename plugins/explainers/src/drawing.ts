// A part as it is drawn: its heading and HTML with what every part starts from, and the recordings its script reads.
// The look's tokens give the colours and fonts, and each has a value of its own for an explainer without a look.
import type { Piece } from "../contract.ts";

const PIECE_CSS = `
html,body{min-height:0;height:auto}
body{margin:0;overflow:hidden;background:var(--canvas,#fff);color:var(--ink,#17191c);font:400 17px/1.5 var(--font,system-ui,sans-serif)}
body *{box-sizing:border-box;min-width:0}
body.under{padding:22px 24px 24px;background:var(--main-soft,#e9eef7)}
body>h2:first-of-type{margin:0 44px 8px 0;font:650 30px/1.15 var(--font-display,var(--font,system-ui));letter-spacing:-.02em;text-wrap:balance}
body.under>h2:first-of-type{font-size:22px}
:where(p){max-width:66ch;margin-block:0}
body>*+*{margin-top:16px}
body>:where(h2:first-of-type)+*,body>:where(h2:first-of-type+style)+*{margin-top:0}
p+p{margin-top:10px}
small{display:block;font-size:14px;line-height:1.4}
code,pre{font-family:var(--font-mono,ui-monospace,monospace);font-size:.9em}
.picture{margin-top:22px}
.stack{display:grid;gap:14px}
.quiet{color:var(--ink-2,#5b6068)}
.hot{color:var(--main-text,var(--main,#1f3a5f))}
.columns{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:20px}
.box{padding:14px 16px;border:1.5px solid var(--line-2,#d6d9de);border-radius:6px;background:var(--surface,#fff)}
.box>b:first-child,.box>strong:first-child{display:block;line-height:1.3}
.box.on{border-color:var(--main,#1f3a5f);background:var(--main-soft,#e9eef7)}
.key{display:flex;flex-wrap:wrap;gap:6px 18px;margin-top:12px;font-size:14px;color:var(--ink-2,#5b6068)}
.key i{display:inline-block;width:20px;height:11px;margin-right:7px;vertical-align:-1px}
.choose{display:inline-flex;justify-self:start;flex-wrap:wrap;overflow:hidden;border:1px solid var(--line-3,#a9afb8);border-radius:5px}
.choose button{min-height:44px;padding:8px 15px;border:0;border-radius:0;background:var(--surface,#fff);color:inherit;font:inherit;cursor:pointer}
.choose button+button{border-left:1px solid var(--line-3,#a9afb8)}
.choose button[aria-pressed=true]{background:var(--ink,#17191c);color:var(--canvas,#fff)}
button:focus-visible{outline:3px solid var(--main,#1f3a5f);outline-offset:2px}
input[type=range]{width:100%;margin:0;min-height:44px;accent-color:var(--main,#1f3a5f)}
.chart{height:260px}
@media(prefers-reduced-motion:reduce){*{animation:none!important;transition:none!important}}
`;

const ESCAPED: Readonly<Record<string, string>> = { "&": "&amp;", "<": "&lt;", ">": "&gt;" };

export function drawingOf(
	{ title, under }: Pick<Piece, "title" | "under">,
	html: string,
	recordings: readonly { readonly id: string; readonly text: string }[],
): string {
	const heading = title.replaceAll(/[&<>]/gu, (sign) => ESCAPED[sign] ?? sign);
	const data = recordings.map(({ id, text }) => `${JSON.stringify(id)}:${scriptValue(text)}`).join(",");

	return [
		`<body data-scroll data-flush${under === null ? "" : ' class="under"'}><style>${PIECE_CSS}</style>`,
		`<script>window.data={${data}}</script>`,
		`<h2 data-name="Title">${heading}</h2>${html}`,
	].join("");
}

/** A recording as a script's value: what it says when it is JSON, its text otherwise. Nothing in it ends the script. */
function scriptValue(text: string): string {
	return (isJson(text) ? text : JSON.stringify(text)).replaceAll("<", String.raw`\u003c`);
}

export function isJson(text: string): boolean {
	try {
		JSON.parse(text);

		return true;
	} catch {
		return false;
	}
}
