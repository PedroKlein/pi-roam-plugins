import "./web.css";
import { type Icon, icon } from "../icons.ts";
import { asked, button, pi, ran, said, tab } from "../parts.ts";
import type { Scene } from "../player.ts";

const step = (name: Icon, text: string, more: string): string =>
	`<div class="step">${icon(name)}<div>${text}<small>${more}</small></div>${icon("right")}</div>`;

const chip = (number: number, id = ""): string => `<span class="cite" data-id="${id}">${number}</span>`;

const source = (mark: string, title: string, site: string, act: string, id = ""): string =>
	`<div class="src">${mark}<div>${title}<small>${site}</small></div>${button(act, "text", id)}</div>`;

const heading = (text: string, count: number): string => `<h5>${text} <i>${count}</i></h5>`;

const bulk = (act: string): string => source("", "Bulk import best practice?", "forum.northwind.example", act, "drop");

const sources = `<div class="find"><span>Search the web, or paste a link</span>${button("Add", "outlined")}</div>
<section>${heading("In the answer", 2)}${source(chip(1).replace("cite", "cite on"), "Request limits", "docs.northwind.example", "Drop")}<div class="go">${button(`${icon("globe")}Show in Browser`, "outlined")}</div><blockquote>“A single call to /orders accepts up to 200 orders. Larger calls are refused with error 413.”</blockquote><small>Under “Orders”, read today at 10:48 PM</small>${source(chip(2), "Version 7 changelog", "docs.northwind.example", "Drop")}</section>
<section class="rest">${heading("Read, not used", 1)}${bulk("Drop")}</section>`;

export const scene: Scene = {
	start: pi({
		place: "Shop",
		sessions: [{ title: "Order limits", isOpen: true, isWorking: true }],
		tabs: `${tab("Chat", { isOpen: true })}${tab(`${icon("book")}Sources`)}`,
		main: asked("Can we send 500 orders to Northwind in one request?"),
	}),
	still: 2,
	beats: [
		{
			say: "You ask something only the other company's pages can answer.",
			play: async (stage) => {
				stage.add(".log", ran("Ran a script · 1 step"));
				await stage.wait(500);
				stage.add(
					".log",
					step("search", "Searching the web for “Northwind API orders per request limit”", "&nbsp;"),
				);
				await stage.wait(900);
				stage.swap(
					".step",
					step("search", "Searched the web for “Northwind API orders per request limit”", "8 results from Brave"),
				);
			},
		},
		{
			say: "The agent reads the pages, and numbers each claim in its answer.",
			hold: 1900,
			play: async (stage) => {
				stage.add(
					".log",
					step("file", "Read 5 pages", "docs.northwind.example, status.northwind.example and 2 more sites"),
				);
				await stage.wait(900);
				stage.add(
					".log",
					said(
						`No. One request takes 200 orders at most ${chip(1, "one")}, and it was 100 until version 7 ${chip(2)}. Split your 500 into three requests.`,
					),
				);
				stage.fill(".s span", "now");
			},
		},
		{
			say: "Press a number to read the sentence it stands on, without searching the page.",
			hold: 2600,
			play: async (stage) => {
				await stage.click("[data-id=one]");
				stage.mark("[data-id=one]", "on");
				stage.pane(sources);
				await stage.wait(400);
			},
		},
		{
			say: "Don't trust a page? Drop it, and the agent stops using it.",
			hold: 2400,
			play: async (stage) => {
				await stage.click("[data-id=drop]");
				stage.swap(
					".rest",
					`<section class="rest in">${heading("Dropped by you", 1)}${bulk("Use again")}</section>`,
				);
			},
		},
	],
};
