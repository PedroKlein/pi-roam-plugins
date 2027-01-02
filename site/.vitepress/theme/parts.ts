import { type Icon, icon } from "./icons.ts";
import pets from "./pets.json";

export type PetName = keyof typeof pets;
export type Mood = "calm" | "walk" | "hop" | "ask" | "sleep" | "work" | "done";

const FRAME_MS: Record<Mood, number> = { calm: 200, walk: 110, hop: 110, ask: 220, sleep: 420, work: 220, done: 130 };

/** Shows `name` in `mood` on `element`. Only Pip has all moods, the others stay calm instead. */
export function showPet(element: HTMLElement, name: PetName, mood: Mood, size = 3): void {
	const { w, h, moods } = pets[name];
	const strips: Partial<Record<Mood, { n: number; src: string }>> = moods;
	const { n, src } = strips[mood] ?? moods.calm;
	element.classList.add("pet");

	Object.assign(element.style, {
		width: `${w * size}px`,
		height: `${h * size}px`,
		backgroundImage: `url(${src})`,
		backgroundSize: `${w * n * size}px 100%`,
		animation: `strip ${n * FRAME_MS[mood]}ms steps(${n}) infinite`,
	});

	element.style.setProperty("--end", `${-w * n * size}px`);
}

/** The dots Pi shows while an agent works. */
export const dots = `<i class="dots">${"<i></i>".repeat(6)}</i>`;
export const logo = `<i class="pi">${"<i></i>".repeat(4)}</i>`;

export interface Session {
	readonly title: string;
	readonly isOpen?: boolean;
	readonly isWorking?: boolean;
	readonly at?: string;
	readonly id?: string;
}

export interface Pi {
	readonly place: string;
	readonly sessions: readonly Session[];
	/** Rows between Search and the place, made with `row`. */
	readonly nav?: string;
	/** Tabs made with `tab`; the chat alone if left out. */
	readonly tabs?: string;
	/** What the title bar shows before the name. */
	readonly bar?: string;
	/** The conversation, or the page when `hasComposer` is false. */
	readonly main: string;
	readonly hasComposer?: boolean;
}

const named = (id?: string): string => (id === undefined ? "" : ` data-id="${id}"`);

export const row = (name: Icon, text: string, id?: string): string =>
	`<div class="n"${named(id)}>${icon(name)}${text}</div>`;

export const tab = (text: string, { isOpen = false, id }: { isOpen?: boolean; id?: string } = {}): string =>
	`<span class="tab${isOpen ? " on" : ""}"${named(id)}>${text}</span>`;

const sessionRow = ({ title, isOpen = false, isWorking = false, at = "now", id }: Session): string =>
	`<div class="s${isOpen ? " on" : ""}"${named(id)}><b>${title}</b><span>${isWorking ? dots : at}</span></div>`;

/** Pi's window: sidebar, tabs, the chat (`.log`) and an empty pane beside it (`.pane`). */
export const pi = ({
	place,
	sessions,
	nav = "",
	tabs = tab("Chat", { isOpen: true }),
	bar = "",
	main,
	hasComposer = true,
}: Pi): string => `<div class="app">
<aside>${row("plus", "New")}${row("search", "Search")}${nav}<div class="n f">${icon("folder")}${place}</div>${sessions.map(sessionRow).join("")}${row("archive", "Archive")}
<div class="foot">${logo}${icon("side")}<span class="inbox">${icon("inbox")}<em></em></span>${icon("layers")}${icon("gear")}</div></aside>
<main><header>${tabs}<span class="plus">${icon("plus")}</span><span class="r">${bar}<a>Ana</a></span></header>
<div class="cols"><div class="chat"><div class="log">${main}</div>${hasComposer ? `<div class="composer"><span>Message Pi…</span>${icon("plus")}${icon("up")}</div>` : ""}</div><div class="pane"></div></div></main></div>`;

/** A message the person sent. */
export const asked = (text: string): string => `<p class="me">${text}</p>`;
/** A message of the agent. */
export const said = (text: string): string => `<p class="it">${text}</p>`;
/** Pi's grey line about what an agent ran. */
export const ran = (text: string): string => `<p class="ran">${text}</p>`;
export const working = `<p class="ran w">${dots} Working…</p>`;

export const button = (text: string, look: "main" | "outlined" | "text" | "plain" = "plain", id?: string): string =>
	`<button tabindex="-1" class="b ${look}"${named(id)}>${text}</button>`;

/** The small line on top of a card: icon, name and a remark at the right. */
export const cardHead = (name: Icon, text: string, remark = ""): string =>
	`<div class="ch">${icon(name)}<span>${text}</span><small>${remark}</small></div>`;

/** The buttons under a card: `left` at the left, `right` at the right. */
export const actions = (left: string, right: string): string => `<div class="act">${left}<span></span>${right}</div>`;

export const done = (text: string): string => `<span class="ok">${icon("check")}${text}</span>`;
