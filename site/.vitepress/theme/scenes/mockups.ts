import "./mockups.css";
import { icon } from "../icons.ts";
import { asked, button, ran, said, working } from "../parts.ts";
import type { Scene } from "../player.ts";
import { beds, huts, large, pin, priced, topTab, writing } from "./artifacts.ts";

const pick = (letter: string): string => `<span class="pick" data-id="pick-${letter}">Pick</span>`;

const chip = (name: "msg" | "layers", text: string): string => `<span class="given">${icon(name)}${text}</span>`;

const composer = (words: string): string =>
	`<div class="composer">${words}<small>${icon("plus")}</small>${icon("up")}</div>`;

const side = `<div class="side talk"><div class="top"><span class="t on">Chat</span><span class="t">Comments</span>${icon("close")}</div><div class="log">${asked("Show me three ways to choose a hut, then payment.")}</div>${composer("<span>Message Pi…</span>")}</div>`;

const tools = `<div class="tools"><span>Move</span><span class="on">${icon("msg")}Comment</span><span>${icon("file")}Note</span><span>${icon("play")}Play</span></div>`;

export const scene: Scene = {
	start: `<div class="scene-artifacts"><div class="scene-mockups blank">${large("Hut booking", topTab("First ideas", true) + topTab("Design system"), huts(pick) + tools, side)}</div></div>`,
	still: 3,
	beats: [
		{
			say: "Ask for a few ways to do it. You see them drawn before anything is built.",
			hold: 1000,
			play: async (stage) => {
				stage.add(".talk .log", working);
				await stage.wait(700);
				stage.mark(".blank", "drawn");
				await stage.wait(900);
				stage.remove(".w");
				stage.add(".talk .log", said("I’d take B: people pick huts along a route."));
			},
		},
		{
			say: "Pick the one you like, then press any part of it and say what to change.",
			hold: 700,
			play: async (stage) => {
				await stage.click("[data-id=pick-b]");
				stage.mark("[data-id=pick-b]", "on");
				stage.add("[data-id=pick-b]", "<i>A</i>");
				stage.mark(".cell-b .screen", "ring");
				await stage.click("[data-id=b-go]");
				stage.mark("[data-id=b-go]", "ring");
				stage.add(
					".work",
					writing("Main button, on B", button("Cancel", "outlined") + button("Add", "main", "add")),
				);
				await stage.type(".txt", "Say what it costs, too.");
				await stage.click("[data-id=add]");
				stage.remove(".writing");
				stage.mark("[data-id=b-go]", "ring", false);
				stage.add(".phone.b", pin("1"));
			},
		},
		{
			say: "Send it with your message, and the agent goes to work on that screen.",
			hold: 1100,
			play: async (stage) => {
				const given = chip("msg", "1 comment") + chip("layers", "Picked B");
				stage.swap(".talk .composer", composer(`<p>${given} <span class="words"></span></p>`));
				await stage.type(".words", "and let people choose their beds");
				await stage.wait(300);
				stage.swap(".talk .composer", composer("<span>Message Pi…</span>"));
				stage.add(".talk .log", asked(`${given} and let people choose their beds`));
				await stage.wait(400);
				stage.add(".cell-b .screen", '<div class="changing">Pi is changing this</div>');
			},
		},
		{
			say: "The button has its price, and the new screen is there for your next comment.",
			hold: 2400,
			play: async (stage) => {
				stage.remove(".changing");
				stage.fill("[data-id=b-go]", priced);
				stage.fill("[data-id=b-label] > span", "<b>B</b> <em>Changed</em>");
				await stage.wait(500);
				stage.mark(".blank", "with-beds");
				stage.add(".screens", beds("<em>New</em>"));
				stage.add(".talk .log", ran("Ran 2 scripts · 2 steps"));
				stage.add(
					".talk .log",
					said("The button on B now says the price, and there is a new screen, Choose beds."),
				);
			},
		},
	],
};
