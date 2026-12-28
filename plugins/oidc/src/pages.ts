// The pages of someone who isn't signed in yet: plain HTML, as Roam's own sign-in links have, since no plugin runs then.
import { SIGN_IN_STORAGE } from "@earendil-works/pi-roam/v1";
import type { HttpResponse, HttpRoute } from "@earendil-works/pi-roam/v1/server";
import { SIGN_IN_PREFIX } from "@earendil-works/pi-roam/v1/server/sign-in";
import { BACK_KEY } from "../contract.ts";
import { messages } from "../messages.ts";
import type { Provider, Setup } from "./file.ts";

export const START_PATH = `${SIGN_IN_PREFIX}oidc/`;

const STATE = "pedroklein.oidc.state";
/** The provider used last in this browser and when that sign-in ends. */
const LAST = "pedroklein.oidc.last";

/** Sends a page without a sign-in to ours, which brings the person back to where they were. */
export const signedOutScript = `(() => { if (window.parent !== window) return; sessionStorage.setItem("${BACK_KEY}", location.href); location.replace("${START_PATH}"); })();`;

const ESCAPES: Readonly<Record<string, string>> = {
	"&": "&amp;",
	"<": "&lt;",
	">": "&gt;",
	'"': "&quot;",
	"'": "&#39;",
};

const escaped = (text: string): string => text.replace(/[&<>"']/g, (found) => ESCAPES[found] ?? "");
/** `value` as script text: no `</script>` in it. */
const scripted = (value: unknown): string => JSON.stringify(value).replaceAll("<", "\\u003c");

/** A page as a route answers it. */
export const html = async (body: string): Promise<HttpResponse> => Promise.resolve({ kind: "html", body });

function page(nonce: string, body: string, script: string): string {
	return `<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${messages("title")}</title>
<link rel="stylesheet" href="/fonts/elanor/niphra-sans.css">
<link rel="stylesheet" href="/tokens.css">
<link rel="stylesheet" href="${START_PATH}page.css">
<main>
${body}
<p id="status" role="status"></p>
</main>
<script nonce="${nonce}">
const status = document.getElementById("status");
const kept = localStorage.getItem(${scripted(SIGN_IN_STORAGE)});
const post = (path, value) => fetch(path, {
	method: "POST",
	headers: { "content-type": "application/json", ...(kept === null ? {} : { authorization: "Bearer " + kept }) },
	body: JSON.stringify(value),
}).then((answer) => answer.json()).catch(() => ({ problem: ${scripted(messages("signInFailed"))} }));
const start = async (way, asked) => {
	status.textContent = ${scripted(messages("signingIn"))};
	const { url, state, problem } = await post("${SIGN_IN_PREFIX}" + way + "/start", asked);
	if (url === undefined) { status.textContent = problem; return; }
	sessionStorage.setItem("${STATE}", state);
	location.assign(url);
};
${script}
</script>
</html>`;
}

/** Where someone picks a provider; `link`: to add an account to the owner who is signed in. */
export function startPage(nonce: string, server: string, { providers, hours }: Setup, link: boolean): string {
	const usable = providers.filter(({ faults }) => faults.length === 0);
	const title = link ? messages("linkTitle") : messages("signInTo", server);
	const [only] = usable;

	if (only === undefined) {
		return page(nonce, `<h1>${escaped(title)}</h1><p>${messages("nobody")}</p>`, "");
	}

	const one = usable.length === 1;
	const intro = link ? messages("linkText") : messages(one ? "comeBack" : "choose");

	const ways = usable.map(({ way, title: name, issuer }) =>
		one
			? `<button class="main" data-way="${way}">${escaped(messages("continueTo", name))}</button>`
			: `<button data-way="${way}"><b>${escaped(name)}</b><span>${escaped(hostOf(issuer))}</span></button>`,
	);

	const names = Object.fromEntries(usable.map(({ way, title: name }) => [way, messages("continueTo", name)]));

	return page(
		nonce,
		`<section id="choose"><h1>${escaped(title)}</h1><p>${escaped(intro)}</p><div class="ways">${ways.join("")}</div></section>
<section id="again" hidden><h1>${messages("signInAgain")}</h1><p>${escaped(messages("ended", hours))}</p>
<button class="main" id="same"></button>${one ? "" : `<button class="plain" id="other">${messages("anotherProvider")}</button>`}</section>`,
		`const asked = { link: ${String(link)} };
const names = ${scripted(names)};
for (const button of document.querySelectorAll("[data-way]")) button.addEventListener("click", () => start(button.dataset.way, asked));
const last = JSON.parse(localStorage.getItem("${LAST}") ?? "null");
const show = (again) => {
	document.getElementById("again").hidden = !again;
	document.getElementById("choose").hidden = again;
};
if (!asked.link && last !== null && names[last.way] !== undefined && last.until <= Date.now()) {
	document.getElementById("same").textContent = names[last.way];
	document.getElementById("same").addEventListener("click", () => start(last.way, asked));
	document.getElementById("other")?.addEventListener("click", () => show(false));
	show(true);
}`,
	);
}

/** Where the provider sends people back to. */
export function callbackPage(nonce: string, { way }: Provider, { hours, providers }: Setup): string {
	return page(
		nonce,
		`<p id="busy">${messages("signingIn")}</p>
<section id="refused" hidden><h1 id="title"></h1><p id="text"></p><ul id="groups"></ul>
<button id="account">${messages("anotherAccount")}</button><a href="${START_PATH}">${messages(providers.length > 1 ? "anotherProvider" : "tryAgain")}</a></section>`,
		`const search = location.search;
history.replaceState(null, "", location.pathname);
const state = sessionStorage.getItem("${STATE}");
sessionStorage.removeItem("${STATE}");
const back = () => {
	const url = new URL(sessionStorage.getItem("${BACK_KEY}") ?? "/", location.origin);
	location.replace(url.origin === location.origin ? url.href : "/");
};
const refuse = ({ title = ${scripted(messages("failedTitle"))}, problem, groups = [] }) => {
	document.getElementById("busy").hidden = true;
	document.getElementById("title").textContent = title;
	document.getElementById("text").textContent = problem;
	document.getElementById("groups").replaceChildren(...groups.map((name) => Object.assign(document.createElement("li"), { textContent: name })));
	document.getElementById("refused").hidden = false;
};
document.getElementById("account").addEventListener("click", () => start(${scripted(way)}, { again: true }));
if (state === null || new URLSearchParams(search).get("state") !== state) refuse({ problem: ${scripted(messages("notStarted"))} });
else post("finish", { search }).then((answer) => {
	if (answer.problem !== undefined) { refuse(answer); return; }
	if (answer.token !== undefined) {
		localStorage.setItem(${scripted(SIGN_IN_STORAGE)}, answer.token);
		localStorage.setItem("${LAST}", JSON.stringify({ way: ${scripted(way)}, until: Date.now() + ${String(hours * 3_600_000)} }));
	}
	back();
});`,
	);
}

export function hostOf(issuer: string): string {
	return URL.canParse(issuer) ? new URL(issuer).host : issuer;
}

export const stylesheet: HttpRoute = async () =>
	Promise.resolve({
		kind: "bytes",
		mime: "text/css; charset=utf-8",
		size: STYLES.length,
		inline: true,
		read: async (offset, length) => Promise.resolve(STYLES.subarray(offset, offset + length)),
	});

const STYLES = Buffer.from(`:root { --semantic-font-family-ui: var(--primitive-font-family-sans-serif); }
body {
	margin: 0;
	min-block-size: 100dvh;
	display: grid;
	place-items: center;
	background: var(--semantic-color-background-canvas);
	color: var(--semantic-color-text-primary);
	font: var(--semantic-typography-ui-primary);
}
main { box-sizing: border-box; inline-size: min(100%, 28rem); padding: 24px; }
section { display: flex; flex-direction: column; gap: 18px; }
[hidden] { display: none !important; }
h1 { margin: 0; font-size: 1.75rem; line-height: 1.2; font-weight: 600; overflow-wrap: anywhere; }
p { margin: 0; color: var(--semantic-color-text-secondary); overflow-wrap: anywhere; }
ul { margin: 0; padding-inline-start: 20px; }
ul:empty, #status:empty { display: none; }
#status { margin-block-start: 18px; color: var(--semantic-color-text-primary); }
.ways { display: flex; flex-direction: column; gap: 10px; }
button {
	box-sizing: border-box;
	inline-size: 100%;
	min-block-size: 48px;
	padding: 10px 16px;
	display: flex;
	justify-content: space-between;
	align-items: center;
	gap: 16px;
	border: 1px solid var(--semantic-color-background-fill-primary);
	border-radius: var(--semantic-dimension-radius-small);
	background: transparent;
	color: var(--semantic-color-text-link);
	font: inherit;
	text-align: start;
	cursor: pointer;
}
button span { color: var(--semantic-color-text-secondary); font-size: 0.875rem; overflow-wrap: anywhere; }
button b { font-weight: 600; }
button.main, #account { justify-content: center; }
button.main { background: var(--semantic-color-background-fill-primary); color: var(--semantic-color-text-on-primary-fill); }
button.main:hover { background: var(--semantic-color-background-fill-primary-hover); }
button.plain { inline-size: auto; align-self: start; min-block-size: 0; padding: 0; border: 0; text-decoration: underline; }
a { color: var(--semantic-color-text-link); }
`);
